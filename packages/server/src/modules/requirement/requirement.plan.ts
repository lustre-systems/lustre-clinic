import {
    dropRequirements,
    planRequirements,
    type RequirementDefaults,
    type RequirementTarget,
} from '@lustre/shared';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { Executor } from '../../db/index.ts';
import { patientRequirements, patients } from '../../db/schema.ts';
import { bookOf } from './requirement.book.ts';
import { defaultsOf } from './requirement.names.ts';

async function defaultIds(executor: Executor, procedureIds: readonly string[]): Promise<RequirementDefaults> {
    const defaults = await defaultsOf(executor, procedureIds);
    const ids = new Map<string, string[]>();
    for (const [procedureId, names] of defaults) {
        const requirementIds = names.map((name) => name.id);
        ids.set(procedureId, requirementIds);
    }
    return ids;
}

/** Two phones booking the same patient at once would each add the same requirement. */
export async function lockPatient(tx: Executor, patientId: string): Promise<void> {
    await tx
        .select({ id: patients.id })
        .from(patients)
        .where(eq(patients.id, patientId))
        .for('no key update');
}

/** Puts what these procedures need on the patient. Call it after the booking or the plan is written. */
export async function addForProcedures(
    tx: Executor,
    patientId: string,
    procedureIds: readonly string[],
    target: RequirementTarget,
    by: string | null,
): Promise<void> {
    if (procedureIds.length === 0) return;
    await lockPatient(tx, patientId);
    const defaults = await defaultIds(tx, procedureIds);
    const book = await bookOf(tx, patientId);
    const planned = planRequirements(procedureIds, target, defaults, book);

    if (planned.take.length > 0) {
        const place =
            'appointmentId' in target ? target : { appointmentId: null, planVisitId: target.planVisitId };
        await tx.update(patientRequirements).set(place).where(inArray(patientRequirements.id, planned.take));
    }
    if (planned.add.length === 0) return;

    const rows = planned.add.map((line) => ({
        id: Bun.randomUUIDv7(),
        patientId,
        ...line,
        ...target,
        addedBy: by,
    }));
    await tx.insert(patientRequirements).values(rows);
}

/** Drops the Pending requirements of work that left a booking or a plan. Call it after the change. */
export async function dropForProcedures(
    tx: Executor,
    patientId: string,
    target: RequirementTarget,
    kept: readonly string[],
): Promise<void> {
    await lockPatient(tx, patientId);
    const defaults = await defaultIds(tx, kept);
    const book = await bookOf(tx, patientId);
    const dropped = dropRequirements(target, kept, defaults, book);

    for (const { id, procedureId, appointmentId } of dropped.move) {
        await tx
            .update(patientRequirements)
            .set({ procedureId, appointmentId })
            .where(eq(patientRequirements.id, id));
    }
    if (dropped.remove.length > 0) {
        // Another phone may have marked one of them since the book was read, and that has to stay.
        const stillPending = and(
            inArray(patientRequirements.id, dropped.remove),
            eq(patientRequirements.status, 'pending'),
            isNull(patientRequirements.removedAt),
        );
        await tx.delete(patientRequirements).where(stillPending);
    }
}
