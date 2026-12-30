import {
    ERROR_CODE,
    isCurrentRequirement,
    isOpenRequirement,
    needsFollowUp,
    type RequirementStatus,
    type RequirementVisit,
    requirementsFor,
    type ToldVia,
    visitOfRequirement,
    type WhatsAppApp,
    WS_EVENT,
} from '@lustre/shared';
import { and, eq, inArray, isNull, ne, type SQL, sql } from 'drizzle-orm';
import type { PgUpdateSetSource } from 'drizzle-orm/pg-core';
import { db, type Executor } from '../../db/index.ts';
import { appointments, branches, patientRequirements, patients, requirements } from '../../db/schema.ts';
import { AppError } from '../../errors/AppError.ts';
import { broadcast } from '../../ws/index.ts';
import { bookOf, booksOf, type PatientBook, type RequirementRow } from './requirement.book.ts';
import { listNames, procedureNames, type RequirementNameUse, resolveChoices } from './requirement.names.ts';
import { lockPatient } from './requirement.plan.ts';
import type { AddRequirementsInput, MarkDoneInput, MarkRequestedInput } from './requirement.schema.ts';

export interface RequirementState {
    id: string;
    requirementId: string;
    name: string;
    status: RequirementStatus;
    byHand: boolean;
    note: string | null;
    addedAt: Date;
    addedBy: string | null;
    requestedAt: Date | null;
    requestedBy: string | null;
    requestedVia: ToldVia | null;
    doneAt: Date | null;
    doneBy: string | null;
}

interface VisitRef {
    id: string;
    startsAt: Date;
}

interface PatientRequirement extends RequirementState {
    procedureId: string | null;
    procedureName: string | null;
    visit: VisitRef | null;
    /** About a visit still to come; the rest is history. */
    current: boolean;
}

interface FollowUpItem {
    id: string;
    name: string;
    status: RequirementStatus;
    addedAt: Date;
    requestedAt: Date | null;
}

interface FollowUp {
    key: string;
    patient: { id: string; name: string; phone: string };
    visit: VisitRef | null;
    procedures: string[];
    whatsappApp: WhatsAppApp;
    items: FollowUpItem[];
}

function stateOf(row: RequirementRow): RequirementState {
    return {
        id: row.id,
        requirementId: row.requirementId,
        name: row.name,
        status: row.status,
        byHand: row.procedureId === null,
        note: row.note,
        addedAt: row.addedAt,
        addedBy: row.addedBy,
        requestedAt: row.requestedAt,
        requestedBy: row.requestedBy,
        requestedVia: row.requestedVia,
        doneAt: row.doneAt,
        doneBy: row.doneBy,
    };
}

function refOf(visit: RequirementVisit | null): VisitRef | null {
    return visit ? { id: visit.id, startsAt: visit.startsAt } : null;
}

/** What each appointment warns about, done ones included, by appointment ID. */
export async function requirementsByAppointment(
    executor: Executor,
    rows: readonly { id: string; patientId: string }[],
): Promise<Map<string, RequirementState[]>> {
    const patientIds = rows.map((row) => row.patientId);
    const books = await booksOf(executor, patientIds);
    const byAppointment = new Map<string, RequirementState[]>();
    for (const { id, patientId } of rows) {
        const book = books.get(patientId);
        const items = book ? requirementsFor(id, book) : [];
        byAppointment.set(id, items.map(stateOf));
    }
    return byAppointment;
}

interface PatientFacts {
    id: string;
    name: string;
    phone: string;
    whatsappApp: WhatsAppApp | null;
}

async function patientFacts(ids: string[]): Promise<Map<string, PatientFacts>> {
    if (ids.length === 0) return new Map();
    const rows = await db
        .select({
            id: patients.id,
            name: patients.name,
            phone: patients.phone,
            whatsappApp: branches.whatsappApp,
        })
        .from(patients)
        .leftJoin(branches, eq(branches.id, patients.branchId))
        .where(inArray(patients.id, ids));
    return new Map(rows.map((row) => [row.id, row]));
}

async function appOfVisits(ids: string[]): Promise<Map<string, WhatsAppApp>> {
    if (ids.length === 0) return new Map();
    const rows = await db
        .select({ id: appointments.id, whatsappApp: branches.whatsappApp })
        .from(appointments)
        .innerJoin(branches, eq(branches.id, appointments.branchId))
        .where(inArray(appointments.id, ids));
    return new Map(rows.map((row) => [row.id, row.whatsappApp]));
}

interface OpenGroup {
    patientId: string;
    visit: RequirementVisit | null;
    items: RequirementRow[];
}

/** One group per patient and visit; everything with nothing booked goes together. */
function openGroups(patientId: string, book: PatientBook): OpenGroup[] {
    const groups = new Map<string, OpenGroup>();
    for (const item of book.items) {
        if (!needsFollowUp(item, book)) continue;
        const visit = visitOfRequirement(item, book);
        const key = visit?.id ?? 'unbooked';
        const group = groups.get(key) ?? { patientId, visit, items: [] };
        group.items.push(item);
        groups.set(key, group);
    }
    return [...groups.values()];
}

/** Booked ones first, soonest first, then what waits longest with nothing booked. */
function bySoonest(a: OpenGroup, b: OpenGroup): number {
    if (a.visit && b.visit) return a.visit.startsAt.getTime() - b.visit.startsAt.getTime();
    if (a.visit || b.visit) return a.visit ? -1 : 1;
    return (a.items[0]?.addedAt.getTime() ?? 0) - (b.items[0]?.addedAt.getTime() ?? 0);
}

/** The work the items are for. Ones added by hand are for whatever the visit is. */
function proceduresOf(group: OpenGroup): string[] {
    const own = group.items.map((item) => item.procedureId).filter((id): id is string => id !== null);
    return [...new Set(own.length > 0 ? own : (group.visit?.procedureIds ?? []))];
}

function followUpItem(row: RequirementRow): FollowUpItem {
    return {
        id: row.id,
        name: row.name,
        status: row.status,
        addedAt: row.addedAt,
        requestedAt: row.requestedAt,
    };
}

async function patientsWithOpen(): Promise<string[]> {
    const rows = await db
        .selectDistinct({ patientId: patientRequirements.patientId })
        .from(patientRequirements)
        .where(and(isNull(patientRequirements.removedAt), ne(patientRequirements.status, 'done')));
    return rows.map((row) => row.patientId);
}

type RowPatch = PgUpdateSetSource<typeof patientRequirements>;

async function write(ids: readonly string[], when: SQL | undefined, patch: RowPatch): Promise<void> {
    const changed = await db
        .update(patientRequirements)
        .set(patch)
        .where(and(inArray(patientRequirements.id, [...ids]), isNull(patientRequirements.removedAt), when))
        .returning({ patientId: patientRequirements.patientId });
    const touched = new Set(changed.map((row) => row.patientId));
    for (const patientId of touched) broadcast(WS_EVENT.REQUIREMENTS_UPDATED, { id: patientId });
}

export const requirementService = {
    names(): Promise<RequirementNameUse[]> {
        return listNames(db);
    },

    async setNameActive(id: string, active: boolean): Promise<void> {
        const [row] = await db
            .update(requirements)
            .set({ active })
            .where(eq(requirements.id, id))
            .returning({ id: requirements.id });
        if (!row) throw AppError.notFound('requirement');
        broadcast(WS_EVENT.REQUIREMENTS_UPDATED);
    },

    async byPatient(patientId: string): Promise<PatientRequirement[]> {
        const book = await bookOf(db, patientId);
        const shown = book.items.filter((item) => item.removedAt === null);
        const procedureIds = shown.map((item) => item.procedureId).filter((id): id is string => id !== null);
        const names = await procedureNames(db, procedureIds);

        return shown.map((item) => {
            const own = book.visits.find((visit) => visit.id === item.appointmentId) ?? null;
            const current = isCurrentRequirement(item, book);
            const ahead = visitOfRequirement(item, book);
            return {
                ...stateOf(item),
                procedureId: item.procedureId,
                procedureName: item.procedureId ? (names.get(item.procedureId) ?? null) : null,
                visit: refOf(current ? ahead : own),
                current,
            };
        });
    },

    /** Everyone with something open: Pending ones to tell, Requested ones to wait for. */
    async followUp(): Promise<FollowUp[]> {
        const patientIds = await patientsWithOpen();
        const books = await booksOf(db, patientIds);
        const groups = [...books].flatMap(([patientId, book]) => openGroups(patientId, book));
        groups.sort(bySoonest);

        const visitIds = groups
            .map((group) => group.visit?.id)
            .filter((id): id is string => id !== undefined);
        const facts = await patientFacts(patientIds);
        const apps = await appOfVisits(visitIds);
        const names = await procedureNames(db, groups.flatMap(proceduresOf));

        return groups.flatMap((group) => {
            const patient = facts.get(group.patientId);
            if (!patient) return [];
            const visitApp = group.visit ? apps.get(group.visit.id) : undefined;
            const procedures = proceduresOf(group).map((id) => names.get(id) ?? '');
            return [
                {
                    key: `${patient.id}:${group.visit?.id ?? 'unbooked'}`,
                    patient: { id: patient.id, name: patient.name, phone: patient.phone },
                    visit: refOf(group.visit),
                    procedures,
                    whatsappApp: visitApp ?? patient.whatsappApp ?? 'regular',
                    items: group.items.map(followUpItem),
                },
            ];
        });
    },

    /** By hand, for one patient. A name that is still open for them is not added twice. */
    async add(input: AddRequirementsInput, by: string | null = null): Promise<void> {
        const added = await db.transaction(async (tx) => {
            await lockPatient(tx, input.patientId);
            const [patient] = await tx
                .select({ id: patients.id })
                .from(patients)
                .where(eq(patients.id, input.patientId))
                .limit(1);
            if (!patient) throw AppError.notFound('patient');

            const names = await resolveChoices(tx, input.requirements);
            const book = await bookOf(tx, input.patientId);
            const open = book.items.filter((item) => needsFollowUp(item, book));
            const openNames = new Set(open.map((item) => item.requirementId));
            const missing = names.filter((name) => !openNames.has(name.id));
            if (missing.length === 0) return false;

            const rows = missing.map((name) => ({
                id: Bun.randomUUIDv7(),
                patientId: input.patientId,
                requirementId: name.id,
                addedBy: by,
            }));
            await tx.insert(patientRequirements).values(rows);
            return true;
        });
        if (added) broadcast(WS_EVENT.REQUIREMENTS_UPDATED, { id: input.patientId });
    },

    async markRequested(input: MarkRequestedInput, by: string | null = null): Promise<void> {
        await write(input.ids, eq(patientRequirements.status, 'pending'), {
            status: 'requested',
            requestedAt: new Date(),
            requestedBy: by,
            requestedVia: input.via,
        });
    },

    /** Takes back a "told" that was a mistake. */
    async undoRequested(ids: readonly string[]): Promise<void> {
        await write(ids, eq(patientRequirements.status, 'requested'), {
            status: 'pending',
            requestedAt: null,
            requestedBy: null,
            requestedVia: null,
        });
    },

    /**
     * Marking a done one again only changes its note, so the first "done by" stands. One statement,
     * so a note is kept even when another phone marks it done at the same moment.
     */
    async markDone(input: MarkDoneInput, by: string | null = null): Promise<void> {
        const { status, doneAt, doneBy } = patientRequirements;
        const now = new Date().toISOString();
        const done = {
            status: 'done' as const,
            doneAt: sql`CASE WHEN ${status} = 'done' THEN ${doneAt} ELSE ${now}::timestamptz END`,
            doneBy: sql`CASE WHEN ${status} = 'done' THEN ${doneBy} ELSE ${by}::text END`,
        };
        if (input.note === undefined) {
            await write(input.ids, ne(status, 'done'), done);
            return;
        }
        await write(input.ids, undefined, { ...done, note: input.note || null });
    },

    /** Back to what it was before it was marked done. */
    async undoDone(ids: readonly string[]): Promise<void> {
        await write(ids, eq(patientRequirements.status, 'done'), {
            status: sql`CASE WHEN ${patientRequirements.requestedAt} IS NULL THEN 'pending' ELSE 'requested' END`,
            doneAt: null,
            doneBy: null,
        });
    },

    /** Off the patient's list. The row stays, with who removed it and when. */
    async remove(id: string, by: string | null = null): Promise<void> {
        const [row] = await db
            .select()
            .from(patientRequirements)
            .where(eq(patientRequirements.id, id))
            .limit(1);
        if (!row) throw AppError.notFound('patient requirement');
        if (!isOpenRequirement(row)) {
            if (row.removedAt) return;
            throw new AppError(ERROR_CODE.VALIDATION, 'a done requirement stays on the record', 422);
        }
        await write([id], ne(patientRequirements.status, 'done'), { removedAt: new Date(), removedBy: by });
    },
};
