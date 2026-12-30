import { placesAround } from '@lustre/shared';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Executor } from '../../db/index.ts';
import { procedureRequirements, procedureTypes, requirements } from '../../db/schema.ts';
import { AppError } from '../../errors/AppError.ts';
import type { RequirementChoice } from './requirement.schema.ts';

export type RequirementName = typeof requirements.$inferSelect;

const parents = alias(procedureTypes, 'parent_procedures');

/** A variant reads with the procedure it belongs to: "Extraction · Surgical". */
const fullProcedureName = sql<string>`
    CASE WHEN ${parents.name} IS NULL THEN ${procedureTypes.name}
         ELSE ${parents.name} || ' · ' || ${procedureTypes.name} END`;

export async function procedureNames(
    executor: Executor,
    ids: readonly string[],
): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    const rows = await executor
        .select({ id: procedureTypes.id, name: fullProcedureName })
        .from(procedureTypes)
        .leftJoin(parents, eq(parents.id, procedureTypes.parentId))
        .where(inArray(procedureTypes.id, [...ids]));
    return new Map(rows.map((row) => [row.id, row.name]));
}

export interface RequirementNameUse extends RequirementName {
    /** The procedures that add it by themselves. */
    procedures: string[];
}

export async function listNames(executor: Executor): Promise<RequirementNameUse[]> {
    const names = await executor
        .select()
        .from(requirements)
        .orderBy(asc(requirements.createdAt), asc(requirements.id));
    const uses = await executor
        .select({ requirementId: procedureRequirements.requirementId, procedure: fullProcedureName })
        .from(procedureRequirements)
        .innerJoin(procedureTypes, eq(procedureTypes.id, procedureRequirements.procedureId))
        .leftJoin(parents, eq(parents.id, procedureTypes.parentId))
        .where(eq(procedureTypes.active, true))
        .orderBy(asc(procedureTypes.sortOrder), asc(procedureTypes.name));

    return names.map((name) => {
        const procedures = uses.filter((use) => use.requirementId === name.id).map((use) => use.procedure);
        return { ...name, procedures };
    });
}

async function findOrCreate(executor: Executor, name: string): Promise<RequirementName> {
    await executor.insert(requirements).values({ id: Bun.randomUUIDv7(), name }).onConflictDoNothing();
    const [row] = await executor
        .select()
        .from(requirements)
        .where(sql`lower(${requirements.name}) = lower(${name})`)
        .limit(1);
    if (!row) throw AppError.internal('requirement insert returned nothing');
    return row;
}

/** The names behind what was picked or typed, in order and once each. A name already there is reused. */
export async function resolveChoices(
    executor: Executor,
    choices: readonly RequirementChoice[],
): Promise<RequirementName[]> {
    const resolved = new Map<string, RequirementName>();
    for (const choice of choices) {
        if ('name' in choice) {
            const row = await findOrCreate(executor, choice.name);
            resolved.set(row.id, row);
            continue;
        }
        const [row] = await executor
            .select()
            .from(requirements)
            .where(eq(requirements.id, choice.id))
            .limit(1);
        if (!row) throw AppError.notFound('requirement');
        resolved.set(row.id, row);
    }
    return [...resolved.values()];
}

export interface ProcedureDefault {
    id: string;
    name: string;
}

/** The names each procedure adds, by procedure ID. Names that were turned off are left out. */
export async function defaultsOf(
    executor: Executor,
    procedureIds?: readonly string[],
): Promise<Map<string, ProcedureDefault[]>> {
    const byProcedure = new Map<string, ProcedureDefault[]>();
    if (procedureIds?.length === 0) return byProcedure;

    const chosen = procedureIds ? inArray(procedureRequirements.procedureId, [...procedureIds]) : undefined;
    const rows = await executor
        .select({
            procedureId: procedureRequirements.procedureId,
            id: requirements.id,
            name: requirements.name,
        })
        .from(procedureRequirements)
        .innerJoin(requirements, eq(requirements.id, procedureRequirements.requirementId))
        .where(and(eq(requirements.active, true), chosen))
        .orderBy(asc(procedureRequirements.sortOrder));

    for (const { procedureId, ...name } of rows) {
        const names = byProcedure.get(procedureId) ?? [];
        names.push(name);
        byProcedure.set(procedureId, names);
    }
    return byProcedure;
}

/**
 * Replaces what a procedure adds. A name typed or picked here is turned back on. One that is off
 * is not shown on the form, so it is not in `choices` and keeps its place for when it is on again.
 */
export async function setDefaults(
    executor: Executor,
    procedureId: string,
    choices: readonly RequirementChoice[],
): Promise<void> {
    const names = await resolveChoices(executor, choices);
    const nameIds = names.map((name) => name.id);
    if (nameIds.length > 0) {
        await executor.update(requirements).set({ active: true }).where(inArray(requirements.id, nameIds));
    }

    const shown = executor
        .select({ id: requirements.id })
        .from(requirements)
        .where(eq(requirements.active, true));
    await executor
        .delete(procedureRequirements)
        .where(
            and(
                eq(procedureRequirements.procedureId, procedureId),
                inArray(procedureRequirements.requirementId, shown),
            ),
        );
    if (nameIds.length === 0) return;

    const hidden = await executor
        .select({ sortOrder: procedureRequirements.sortOrder })
        .from(procedureRequirements)
        .where(eq(procedureRequirements.procedureId, procedureId));
    const taken = hidden.map((row) => row.sortOrder);
    const places = placesAround(taken, nameIds.length);

    const rows = nameIds.map((requirementId, index) => ({
        id: Bun.randomUUIDv7(),
        procedureId,
        requirementId,
        sortOrder: places[index] ?? index,
    }));
    await executor.insert(procedureRequirements).values(rows);
}
