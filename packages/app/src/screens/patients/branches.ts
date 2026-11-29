import type { Branch } from '../day/data/types';

type BranchSummary = Pick<Branch, 'id' | 'name' | 'active'>;

export const NO_BRANCH = 'No branch';

export type BranchFilter = { kind: 'all' } | { kind: 'none' } | { kind: 'branch'; id: string };

export const ALL_BRANCHES: BranchFilter = { kind: 'all' };

export function defaultBranchOf(
    picked: string | null,
    scheduled: string | null,
    open: readonly Pick<Branch, 'id'>[],
): string | null {
    const ids = new Set(open.map((branch) => branch.id));
    if (picked !== null && ids.has(picked)) return picked;
    if (scheduled !== null && ids.has(scheduled)) return scheduled;
    return open.length === 1 ? (open[0]?.id ?? null) : null;
}

export function branchOptionsOf(
    branches: readonly BranchSummary[],
    current: string,
): { value: string; label: string }[] {
    const shown = branches.filter((branch) => branch.active || branch.id === current);
    return [
        { value: '', label: NO_BRANCH },
        ...shown.map((branch) => ({ value: branch.id, label: branch.name })),
    ];
}

export function hasBranches(branches: readonly Pick<Branch, 'active'>[] | undefined): boolean {
    return (branches ?? []).filter((branch) => branch.active).length > 1;
}

export function choosesBranch(branches: readonly BranchSummary[] | undefined, current: string): boolean {
    if (hasBranches(branches)) return true;
    return current !== '' && !(branches ?? []).some((branch) => branch.active && branch.id === current);
}

export function branchLabelOf(
    branchId: string | null,
    branches: readonly BranchSummary[] | undefined,
    t: (copy: string) => string,
): string | undefined {
    if (!branches || !hasBranches(branches)) return undefined;
    if (branchId === null) return t(NO_BRANCH);
    return branches.find((branch) => branch.id === branchId)?.name;
}

export function branchFilterInput(filter: BranchFilter): { branchId?: string | null } {
    if (filter.kind === 'none') return { branchId: null };
    if (filter.kind === 'branch') return { branchId: filter.id };
    return {};
}
