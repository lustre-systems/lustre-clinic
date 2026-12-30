import {
    clinicDayRange,
    dropRequirements,
    planRequirements,
    type RequirementBook,
    type RequirementDefaults,
    type RequirementTarget,
    type RequirementVisit,
    todayKey,
} from '@lustre/shared';
import { type AppointmentRow, getDb, type PatientRequirementRow } from '../db';
import { uuidv7 } from '../rules';
import { defaultsOf } from './requirementNames';

function visitOf(row: AppointmentRow): RequirementVisit {
    const db = getDb();
    const visit = db.visits.find((candidate) => candidate.appointmentId === row.id);
    const lines = visit
        ? db.visitProcedures.filter((line) => line.visitId === visit.id)
        : db.appointmentProcedures.filter((line) => line.appointmentId === row.id);
    return {
        id: row.id,
        startsAt: row.startsAt,
        status: row.status,
        arrived: visit !== undefined,
        procedureIds: lines.map((line) => line.procedureId),
    };
}

export function bookOf(patientId: string): RequirementBook<PatientRequirementRow> {
    const db = getDb();
    const visits = db.appointments.filter(
        (row) => row.patientId === patientId && !row.isImported && !row.isOpeningBalance,
    );
    return {
        items: db.patientRequirements.filter((row) => row.patientId === patientId),
        visits: visits.map(visitOf),
        dayStart: clinicDayRange(todayKey()).from,
    };
}

function defaultIds(procedureIds: readonly string[]): RequirementDefaults {
    return new Map(procedureIds.map((id) => [id, defaultsOf(id).map((name) => name.id)]));
}

export function newRequirement(
    row: Pick<PatientRequirementRow, 'patientId' | 'requirementId' | 'addedBy'> &
        Partial<PatientRequirementRow>,
): PatientRequirementRow {
    return {
        id: uuidv7(),
        procedureId: null,
        appointmentId: null,
        planVisitId: null,
        status: 'pending',
        note: null,
        addedAt: new Date(),
        requestedAt: null,
        requestedBy: null,
        requestedVia: null,
        doneAt: null,
        doneBy: null,
        removedAt: null,
        removedBy: null,
        ...row,
    };
}

export function addForProcedures(
    patientId: string,
    procedureIds: readonly string[],
    target: RequirementTarget,
    by: string | null,
): void {
    if (procedureIds.length === 0) return;
    const db = getDb();
    const planned = planRequirements(procedureIds, target, defaultIds(procedureIds), bookOf(patientId));
    const place =
        'appointmentId' in target ? target : { appointmentId: null, planVisitId: target.planVisitId };
    for (const row of db.patientRequirements) {
        if (planned.take.includes(row.id)) Object.assign(row, place);
    }
    for (const line of planned.add) {
        db.patientRequirements.push(newRequirement({ patientId, ...line, ...target, addedBy: by }));
    }
}

export function dropForProcedures(
    patientId: string,
    target: RequirementTarget,
    kept: readonly string[],
): void {
    const db = getDb();
    const dropped = dropRequirements(target, kept, defaultIds(kept), bookOf(patientId));
    for (const { id, procedureId, appointmentId } of dropped.move) {
        const row = db.patientRequirements.find((candidate) => candidate.id === id);
        if (row) Object.assign(row, { procedureId, appointmentId });
    }
    db.patientRequirements = db.patientRequirements.filter((row) => !dropped.remove.includes(row.id));
}
