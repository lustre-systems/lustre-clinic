import type { RequirementChoice, RequirementName } from '../day/data';

/** A name picked for a list. One that was just typed has no ID until the list is saved. */
export interface PickedName {
    id: string | null;
    name: string;
}

export function sameName(a: string, b: string): boolean {
    return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export function isPicked(picked: readonly PickedName[], name: string): boolean {
    return picked.some((row) => sameName(row.name, name));
}

export function togglePicked(picked: readonly PickedName[], row: PickedName): PickedName[] {
    if (isPicked(picked, row.name)) return picked.filter((other) => !sameName(other.name, row.name));
    return [...picked, row];
}

export function toChoices(picked: readonly PickedName[]): RequirementChoice[] {
    return picked.map((row) => (row.id ? { id: row.id } : { name: row.name }));
}

export interface PickerRows {
    rows: PickedName[];
    /** What was typed, when no name on the list is exactly that. */
    addable: string | null;
}

/**
 * The names to show for what was typed. A name that is turned off is not offered, but typing it in
 * full finds it, so the clinic never ends up with it twice.
 */
export function pickerRows(
    names: readonly RequirementName[],
    picked: readonly PickedName[],
    query: string,
): PickerRows {
    const typed = query.trim();
    const offered: PickedName[] = names.filter((row) => row.active).map(({ id, name }) => ({ id, name }));
    const typedBefore = picked.filter((row) => !offered.some((other) => sameName(other.name, row.name)));
    const all = [...offered, ...typedBefore];
    if (typed === '') return { rows: all, addable: null };

    const rows = all.filter((row) => row.name.toLowerCase().includes(typed.toLowerCase()));
    const known = all.some((row) => sameName(row.name, typed));
    return { rows, addable: known ? null : typed };
}

export function pickedFrom(names: readonly RequirementName[], typed: string): PickedName {
    const known = names.find((row) => sameName(row.name, typed));
    return known ? { id: known.id, name: known.name } : { id: null, name: typed.trim() };
}
