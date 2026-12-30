import { clinicDayRange, type RequirementBook, type RequirementVisit, todayKey } from '@lustre/shared';
import { and, asc, eq, inArray } from 'drizzle-orm';
import type { Executor } from '../../db/index.ts';
import {
    appointmentProcedures,
    appointments,
    patientRequirements,
    requirements,
    visitProcedures,
    visits,
} from '../../db/schema.ts';

export type RequirementRow = typeof patientRequirements.$inferSelect & { name: string };
export type PatientBook = RequirementBook<RequirementRow>;

type Lines = Map<string, string[]>;

function gather(rows: readonly { ownerId: string; procedureId: string }[]): Lines {
    const lines: Lines = new Map();
    for (const { ownerId, procedureId } of rows) {
        const held = lines.get(ownerId) ?? [];
        held.push(procedureId);
        lines.set(ownerId, held);
    }
    return lines;
}

async function bookedLines(executor: Executor, appointmentIds: string[]): Promise<Lines> {
    if (appointmentIds.length === 0) return new Map();
    const rows = await executor
        .select({
            ownerId: appointmentProcedures.appointmentId,
            procedureId: appointmentProcedures.procedureId,
        })
        .from(appointmentProcedures)
        .where(inArray(appointmentProcedures.appointmentId, appointmentIds))
        .orderBy(asc(appointmentProcedures.sortOrder));
    return gather(rows);
}

async function visitLines(executor: Executor, visitIds: string[]): Promise<Lines> {
    if (visitIds.length === 0) return new Map();
    const rows = await executor
        .select({ ownerId: visitProcedures.visitId, procedureId: visitProcedures.procedureId })
        .from(visitProcedures)
        .where(inArray(visitProcedures.visitId, visitIds));
    return gather(rows);
}

async function visitsOf(executor: Executor, patientIds: string[]): Promise<Map<string, RequirementVisit[]>> {
    const rows = await executor
        .select({
            id: appointments.id,
            patientId: appointments.patientId,
            startsAt: appointments.startsAt,
            status: appointments.status,
            visitId: visits.id,
        })
        .from(appointments)
        .leftJoin(visits, eq(visits.appointmentId, appointments.id))
        .where(
            and(
                inArray(appointments.patientId, patientIds),
                eq(appointments.isImported, false),
                eq(appointments.isOpeningBalance, false),
            ),
        );

    const notArrived = rows.filter((row) => row.visitId === null).map((row) => row.id);
    const arrived = rows.map((row) => row.visitId).filter((id): id is string => id !== null);
    const booked = await bookedLines(executor, notArrived);
    const held = await visitLines(executor, arrived);

    const byPatient = new Map<string, RequirementVisit[]>();
    for (const row of rows) {
        const procedureIds = row.visitId ? held.get(row.visitId) : booked.get(row.id);
        const list = byPatient.get(row.patientId) ?? [];
        list.push({
            id: row.id,
            startsAt: row.startsAt,
            status: row.status,
            arrived: row.visitId !== null,
            procedureIds: procedureIds ?? [],
        });
        byPatient.set(row.patientId, list);
    }
    return byPatient;
}

/** Every requirement and visit of these patients, for the shared rules to read. */
export async function booksOf(
    executor: Executor,
    patientIds: readonly string[],
): Promise<Map<string, PatientBook>> {
    const ids = [...new Set(patientIds)];
    if (ids.length === 0) return new Map();

    const items = await executor
        .select({ item: patientRequirements, name: requirements.name })
        .from(patientRequirements)
        .innerJoin(requirements, eq(requirements.id, patientRequirements.requirementId))
        .where(inArray(patientRequirements.patientId, ids))
        .orderBy(asc(patientRequirements.addedAt), asc(patientRequirements.id));
    const visitsByPatient = await visitsOf(executor, ids);
    const dayStart = clinicDayRange(todayKey()).from;

    const books = new Map<string, PatientBook>();
    for (const id of ids) {
        const own = items.filter((row) => row.item.patientId === id);
        books.set(id, {
            items: own.map((row) => ({ ...row.item, name: row.name })),
            visits: visitsByPatient.get(id) ?? [],
            dayStart,
        });
    }
    return books;
}

export async function bookOf(executor: Executor, patientId: string): Promise<PatientBook> {
    const books = await booksOf(executor, [patientId]);
    return books.get(patientId) ?? { items: [], visits: [], dayStart: new Date() };
}
