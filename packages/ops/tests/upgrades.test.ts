import { expect, test } from 'bun:test';
import { versionChange } from '../server/dependencies/versions.ts';
import { batchPrompt } from '../server/upgrades/prompt.ts';
import { batchBranch, parseStarted } from '../server/upgrades/t3.ts';

const UPGRADE = {
    branch: 'renovate/fallow-4.x',
    title: 'update dependency fallow to v4',
    changes: [versionChange('fallow', '^3.25.0', '^4.0.0')],
    pullRequest: null,
};

test('one prompt covers the whole batch, with the rules that keep the clinic safe', () => {
    const redis = {
        branch: 'renovate/redis',
        title: 'update redis',
        changes: [versionChange('redis', '7-alpine', '8-alpine')],
        pullRequest: 158,
    };
    const prompt = batchPrompt([UPGRADE, redis], 'iOS starts soon.', []);
    expect(prompt).toContain('fallow: 3.25.0 → 4.0.0 (major)');
    expect(prompt).toContain('redis: 7-alpine → 8-alpine (major)');
    expect(prompt).toContain('#158');
    expect(prompt).toContain('iOS starts soon.');
    expect(prompt).toContain('Use subagents if you think they help.');
    expect(prompt).toContain('Never run `bun ship` or `bun play`, and never merge.');
    expect(prompt).toContain('Never connect to the clinic server');
});

test('each batch gets its own branch', () => {
    expect(batchBranch(new Date('2026-12-30T11:05:00Z'))).toBe('upgrade/batch-202612301105');
});

test('parseStarted reads the thread id', () => {
    expect(parseStarted('{"threadId":"a","runId":"b"}')).toBe('a');
});
