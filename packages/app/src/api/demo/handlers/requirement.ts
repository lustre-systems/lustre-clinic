import {
    ERROR_CODE,
    isCurrentRequirement,
    needsFollowUp,
    type RequirementBook,
    type RequirementVisit,
    requirementsFor,
    visitOfRequirement,
    WS_EVENT,
} from '@lustre/shared';
import type { RouterInput, RouterOutput } from '../../types';
import { getDb, type PatientRequirementRow, save } from '../db';
import { broadcast } from '../events';
import { DemoError } from '../rules';
import type { Dated } from '../wire';
import type { DemoCaller } from './device';
import { requirePatient } from './patient';
import { fullProcedureName, procedureNameOf, requirementNameOf, resolveChoices } from './requirementNames';
import { bookOf, newRequirement } from './requirementPlan';

type State = Dated<RouterOutput['appointment']['byId']['requirements'][number]>;
type PatientRequirement = Dated<RouterOutput['requirement']['byPatient'][number]>;
type FollowUp = Dated<RouterOutput['requirement']['followUp'][number]>;
type Names = Dated<RouterOutput['requirement']['names']>;

function stateOf(row: PatientRequirementRow): State {
    return {
        id: row.id,
        requirementId: row.requirementId,
        name: requirementNameOf(row.requirementId),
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

function refOf(visit: RequirementVisit | null): PatientRequirement['visit'] {
    return visit ? { id: visit.id, startsAt: visit.startsAt } : null;
}

export function requirementsOf(patientId: string, appointmentId: string): State[] {
    return requirementsFor(appointmentId, bookOf(patientId)).map(stateOf);
}

function written(): void {
    save();
    broadcast(WS_EVENT.REQUIREMENTS_UPDATED);
}

function change(
    ids: readonly string[],
    when: (row: PatientRequirementRow) => boolean,
    patch: (row: PatientRequirementRow) => Partial<PatientRequirementRow>,
): void {
    const rows = getDb().patientRequirements.filter(
        (row) => ids.includes(row.id) && row.removedAt === null && when(row),
    );
    for (const row of rows) Object.assign(row, patch(row));
    if (rows.length > 0) written();
}

function followUpGroup(
    patientId: string,
    visit: RequirementVisit | null,
    items: PatientRequirementRow[],
): FollowUp {
    const db = getDb();
    const patient = db.patients.find((row) => row.id === patientId);
    const appointment = db.appointments.find((row) => row.id === visit?.id);
    const branchId = appointment?.branchId ?? patient?.branchId;
    const branch = db.branches.find((row) => row.id === branchId);
    const own = items.map((item) => item.procedureId).filter((id): id is string => id !== null);
    const procedureIds = new Set(own.length > 0 ? own : (visit?.procedureIds ?? []));

    return {
        key: `${patientId}:${visit?.id ?? 'unbooked'}`,
        patient: { id: patientId, name: patient?.name ?? '', phone: patient?.phone ?? '' },
        visit: refOf(visit),
        procedures: [...procedureIds].map(procedureNameOf),
        whatsappApp: branch?.whatsappApp ?? 'regular',
        items: items.map(({ id, requirementId, status, addedAt, requestedAt }) => ({
            id,
            name: requirementNameOf(requirementId),
            status,
            addedAt,
            requestedAt,
        })),
    };
}

function groupsOf(patientId: string, book: RequirementBook<PatientRequirementRow>): FollowUp[] {
    const groups = new Map<string, { visit: RequirementVisit | null; items: PatientRequirementRow[] }>();
    for (const item of book.items) {
        if (!needsFollowUp(item, book)) continue;
        const visit = visitOfRequirement(item, book);
        const group = groups.get(visit?.id ?? '') ?? { visit, items: [] };
        group.items.push(item);
        groups.set(visit?.id ?? '', group);
    }
    return [...groups.values()].map((group) => followUpGroup(patientId, group.visit, group.items));
}

function bySoonest(a: FollowUp, b: FollowUp): number {
    if (a.visit && b.visit) return a.visit.startsAt.getTime() - b.visit.startsAt.getTime();
    if (a.visit || b.visit) return a.visit ? -1 : 1;
    return (a.items[0]?.addedAt.getTime() ?? 0) - (b.items[0]?.addedAt.getTime() ?? 0);
}

export const requirementHandlers = {
    names(): Names {
        const db = getDb();
        return db.requirements.map((name) => {
            const lines = db.procedureRequirements.filter((row) => row.requirementId === name.id);
            const used = db.procedureTypes.filter(
                (row) => row.active && lines.some((line) => line.procedureId === row.id),
            );
            used.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
            return { ...name, procedures: used.map(fullProcedureName) };
        });
    },

    setNameActive(input: RouterInput['requirement']['setNameActive']): void {
        const row = getDb().requirements.find((candidate) => candidate.id === input.id);
        if (!row) throw DemoError.notFound('requirement');
        row.active = input.active;
        written();
    },

    byPatient(input: RouterInput['requirement']['byPatient']): PatientRequirement[] {
        const book = bookOf(input.patientId);
        const shown = book.items.filter((item) => item.removedAt === null);
        return shown.map((item) => {
            const own = book.visits.find((visit) => visit.id === item.appointmentId) ?? null;
            const current = isCurrentRequirement(item, book);
            return {
                ...stateOf(item),
                procedureId: item.procedureId,
                procedureName: item.procedureId ? procedureNameOf(item.procedureId) : null,
                visit: refOf(current ? visitOfRequirement(item, book) : own),
                current,
            };
        });
    },

    followUp(): FollowUp[] {
        const patientIds = new Set(getDb().patientRequirements.map((row) => row.patientId));
        const groups = [...patientIds].flatMap((patientId) => groupsOf(patientId, bookOf(patientId)));
        return groups.sort(bySoonest);
    },

    add(input: RouterInput['requirement']['add'], caller?: DemoCaller): void {
        requirePatient(input.patientId);
        const names = resolveChoices(input.requirements);
        const book = bookOf(input.patientId);
        const open = book.items.filter((item) => needsFollowUp(item, book));
        const missing = names.filter((name) => !open.some((item) => item.requirementId === name.id));
        for (const name of missing) {
            const row = newRequirement({
                patientId: input.patientId,
                requirementId: name.id,
                addedBy: caller?.label ?? null,
            });
            getDb().patientRequirements.push(row);
        }
        written();
    },

    markRequested(input: RouterInput['requirement']['markRequested'], caller?: DemoCaller): void {
        const pending = (row: PatientRequirementRow) => row.status === 'pending';
        change(input.ids, pending, () => ({
            status: 'requested',
            requestedAt: new Date(),
            requestedBy: caller?.label ?? null,
            requestedVia: input.via,
        }));
    },

    undoRequested(input: RouterInput['requirement']['undoRequested']): void {
        const requested = (row: PatientRequirementRow) => row.status === 'requested';
        change(input.ids, requested, () => ({
            status: 'pending',
            requestedAt: null,
            requestedBy: null,
            requestedVia: null,
        }));
    },

    markDone(input: RouterInput['requirement']['markDone'], caller?: DemoCaller): void {
        const isDone = (row: PatientRequirementRow) => row.status === 'done';
        const note = input.note === undefined ? undefined : input.note?.trim() || null;
        const noted = note === undefined ? {} : { note };
        if (note !== undefined) change(input.ids, isDone, () => noted);
        change(
            input.ids,
            (row) => !isDone(row),
            () => ({ status: 'done', doneAt: new Date(), doneBy: caller?.label ?? null, ...noted }),
        );
    },

    undoDone(input: RouterInput['requirement']['undoDone']): void {
        change(
            input.ids,
            (row) => row.status === 'done',
            (row) => ({ status: row.requestedAt ? 'requested' : 'pending', doneAt: null, doneBy: null }),
        );
    },

    remove(input: RouterInput['requirement']['remove'], caller?: DemoCaller): void {
        const row = getDb().patientRequirements.find((candidate) => candidate.id === input.id);
        if (!row) throw DemoError.notFound('patient requirement');
        if (row.removedAt) return;
        if (row.status === 'done') {
            throw new DemoError(ERROR_CODE.VALIDATION, 'a done requirement stays on the record', 422);
        }
        change(
            [row.id],
            () => true,
            () => ({ removedAt: new Date(), removedBy: caller?.label ?? null }),
        );
    },
};
