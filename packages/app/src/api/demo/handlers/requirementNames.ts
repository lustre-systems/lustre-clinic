import { placesAround } from '@lustre/shared';
import type { RouterInput } from '../../types';
import { getDb, type ProcedureTypeRow, type RequirementNameRow } from '../db';
import { DemoError, uuidv7 } from '../rules';

type Choices = RouterInput['requirement']['add']['requirements'];

export function fullProcedureName(procedure: ProcedureTypeRow): string {
    const parent = getDb().procedureTypes.find((row) => row.id === procedure.parentId);
    return parent ? `${parent.name} · ${procedure.name}` : procedure.name;
}

export function procedureNameOf(procedureId: string): string {
    const procedure = getDb().procedureTypes.find((row) => row.id === procedureId);
    return procedure ? fullProcedureName(procedure) : '';
}

export function requirementNameOf(requirementId: string): string {
    return getDb().requirements.find((row) => row.id === requirementId)?.name ?? '';
}

function findOrCreate(typed: string): RequirementNameRow {
    const db = getDb();
    const name = typed.trim();
    const found = db.requirements.find((row) => row.name.toLowerCase() === name.toLowerCase());
    if (found) return found;
    const row: RequirementNameRow = { id: uuidv7(), name, active: true, createdAt: new Date() };
    db.requirements.push(row);
    return row;
}

export function resolveChoices(choices: Choices): RequirementNameRow[] {
    const resolved = new Set<RequirementNameRow>();
    for (const choice of choices) {
        if ('name' in choice) {
            resolved.add(findOrCreate(choice.name));
            continue;
        }
        const row = getDb().requirements.find((candidate) => candidate.id === choice.id);
        if (!row) throw DemoError.notFound('requirement');
        resolved.add(row);
    }
    return [...resolved];
}

export function defaultsOf(procedureId: string): { id: string; name: string }[] {
    const db = getDb();
    const lines = db.procedureRequirements.filter((row) => row.procedureId === procedureId);
    lines.sort((a, b) => a.sortOrder - b.sortOrder);
    return lines.flatMap((line) => {
        const name = db.requirements.find((row) => row.id === line.requirementId);
        return name?.active ? [{ id: name.id, name: name.name }] : [];
    });
}

export function setDefaults(procedureId: string, choices: Choices): void {
    const db = getDb();
    const names = resolveChoices(choices);
    for (const name of names) name.active = true;

    const shown = new Set(db.requirements.filter((row) => row.active).map((row) => row.id));
    db.procedureRequirements = db.procedureRequirements.filter(
        (row) => row.procedureId !== procedureId || !shown.has(row.requirementId),
    );
    const hidden = db.procedureRequirements.filter((row) => row.procedureId === procedureId);
    const taken = hidden.map((row) => row.sortOrder);
    const places = placesAround(taken, names.length);
    for (const [index, name] of names.entries()) {
        const sortOrder = places[index] ?? index;
        db.procedureRequirements.push({ id: uuidv7(), procedureId, requirementId: name.id, sortOrder });
    }
}
