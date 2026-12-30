import { expect, test } from 'bun:test';
import { versionChange } from '../server/dependencies/versions.ts';
import { upgradePrompt } from '../server/upgrades/prompt.ts';
import { parseStarted } from '../server/upgrades/t3.ts';
import { worktreeBranch } from '../server/upgrades/upgrades.service.ts';

const UPGRADE = {
    branch: 'renovate/fallow-4.x',
    title: 'update dependency fallow to v4',
    changes: [versionChange('fallow', '^3.25.0', '^4.0.0')],
    pullRequest: null,
};

test('the prompt carries the versions, the plans and the rules that keep the clinic safe', () => {
    const prompt = upgradePrompt(UPGRADE, 'iOS starts soon.', undefined);
    expect(prompt).toContain('fallow: 3.25.0 → 4.0.0 (major)');
    expect(prompt).toContain('iOS starts soon.');
    expect(prompt).toContain('Never run `bun ship` or `bun play`, and never merge.');
    expect(prompt).toContain('Never connect to the clinic server');
});

test('an update with a pull request starts from its branch', () => {
    const prompt = upgradePrompt({ ...UPGRADE, pullRequest: 158 }, 'x', undefined);
    expect(prompt).toContain('#158');
    expect(prompt).toContain('Merge `origin/renovate/fallow-4.x` into your branch');
});

test('each try gets its own branch', () => {
    const branch = worktreeBranch('renovate/fallow-4.x', new Date('2026-12-30T11:05:00Z'));
    expect(branch).toBe('upgrade/fallow-4.x-202612301105');
});

test('parseStarted reads the thread id', () => {
    expect(parseStarted('{"threadId":"a","runId":"b"}')).toBe('a');
});
