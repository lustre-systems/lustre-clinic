import { type AdviceItem, adviceFor } from '../../server/advice/match.ts';
import type { SavedAdvice } from '../../server/advice/store.ts';
import type { UpdatePullRequest } from '../../server/dependencies/github.ts';
import type { WaitingUpdate } from '../../server/dependencies/renovate.ts';
import type { VersionChange } from '../../server/dependencies/versions.ts';

export type Group = AdviceItem['verdict'] | 'unsorted';

export interface UpdateRow {
    branch: string;
    title: string;
    changes: VersionChange[];
    pullRequest: UpdatePullRequest | null;
    waiting: WaitingUpdate | null;
    item: AdviceItem | null;
}

function toRows(pullRequests: UpdatePullRequest[], waiting: WaitingUpdate[]): Omit<UpdateRow, 'item'>[] {
    const open = pullRequests.map((pullRequest) => {
        const { branch, title, changes } = pullRequest;
        return { branch, title, changes, pullRequest, waiting: null };
    });
    const pending = waiting.map((update) => {
        const { branch, title, changes } = update;
        return { branch, title, changes, pullRequest: null, waiting: update };
    });
    return [...open, ...pending];
}

export function groupUpdates(
    pullRequests: UpdatePullRequest[],
    waiting: WaitingUpdate[],
    advice: SavedAdvice | null,
): Record<Group, UpdateRow[]> {
    const groups: Record<Group, UpdateRow[]> = { safe: [], later: [], breaks: [], unsorted: [] };
    for (const row of toRows(pullRequests, waiting)) {
        const item = adviceFor(row, advice);
        groups[item?.verdict ?? 'unsorted'].push({ ...row, item });
    }
    return groups;
}
