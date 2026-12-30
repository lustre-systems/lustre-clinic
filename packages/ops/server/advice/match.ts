import { type VersionChange, versionKey } from '../dependencies/versions.ts';
import type { Advice } from './claude.ts';

export type AdviceItem = Advice['items'][number];

interface VersionedAdvice {
    items: AdviceItem[];
    /** The versions each branch had when Claude looked. */
    versions: Record<string, string>;
}

/** Advice counts only for the versions it was written for, so an update with no known versions has none. */
export function adviceFor(
    { branch, changes }: { branch: string; changes: VersionChange[] },
    advice: VersionedAdvice | null,
): AdviceItem | null {
    if (!advice || changes.length === 0) return null;
    if (advice.versions[branch] !== versionKey(changes)) return null;
    return advice.items.find((item) => item.branch === branch) ?? null;
}

export function coversEachOnce(items: AdviceItem[], branches: string[]): boolean {
    const answered = items.map((item) => item.branch).sort();
    const asked = branches.toSorted();
    return answered.length === asked.length && answered.every((branch, index) => branch === asked[index]);
}
