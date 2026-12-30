import { expect, test } from 'bun:test';
import { versionChange, versionKey } from '../server/dependencies/versions.ts';
import { groupUpdates } from '../web/components/updateGroups.ts';

function waiting(branch: string) {
    const changes = [versionChange(branch, '1.0.0', '2.0.0')];
    return { branch, title: branch, changes, needsApproval: true, requested: false };
}

function item(branch: string, verdict: 'safe' | 'later' | 'breaks') {
    return { branch, verdict, line: '', details: [], needsApk: false, sources: [] };
}

test('updates go in their group, and ones whose versions moved on are unsorted', () => {
    const updates = [waiting('a'), waiting('b'), waiting('c'), waiting('new')];
    const current = (index: number) => versionKey(updates[index]?.changes ?? []);
    const advice = {
        at: 1,
        plans: '',
        versions: { a: current(0), b: current(1), c: 'c@1.0.0>1.5.0' },
        items: [item('a', 'safe'), item('b', 'breaks'), item('c', 'later')],
    };

    const groups = groupUpdates([], updates, advice);
    expect(groups.safe.map((row) => row.branch)).toEqual(['a']);
    expect(groups.breaks.map((row) => row.branch)).toEqual(['b']);
    expect(groups.later).toEqual([]);
    expect(groups.unsorted.map((row) => row.branch)).toEqual(['c', 'new']);
});
