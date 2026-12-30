import { describe, expect, test } from 'bun:test';
import { parseAudit } from '../server/dependencies/audit.ts';
import { ciState } from '../server/dependencies/github.ts';
import {
    parseDependencies,
    parsePullRequestChanges,
    parseWaitingUpdates,
    tickBranch,
} from '../server/dependencies/renovate.ts';
import { withoutPullRequest } from '../server/dependencies/updates.ts';
import { versionChange } from '../server/dependencies/versions.ts';

// Lines copied from the issue Renovate writes.
const BODY = `## Pending Approval

 - [ ] <!-- approve-branch=renovate/docker-images -->chore(deps): update docker images (\`alpine\`, \`glitchtip/glitchtip\`)
 - [ ] <!-- approve-branch=renovate/major-docker-images -->chore(deps): update docker images (major) (\`redis\`)
 - [ ] <!-- approve-all-pending-prs -->🔐 **Create all pending approval PRs at once** 🔐

## Pending Status Checks

 - [x] <!-- unpend-branch=renovate/fallow-4.x -->chore(deps): update dependency fallow to v4

## Open

 - [ ] <!-- rebase-branch=renovate/minor-and-patch -->[chore(deps): update minor and patch](../pull/158) (\`zod\`)

<details><summary>docker-compose (1)</summary>
<details><summary>compose.yaml (3)</summary>

 - \`redis 7-alpine\` → [Updates: \`8-alpine\`]
 - \`glitchtip/glitchtip v4.2.2\` → [Updates: \`v4.2.10\`, \`7.0.3\`]
 - \`glitchtip/glitchtip v4.2.2\` → [Updates: \`v4.2.10\`, \`7.0.3\`]

</details>
<details><summary>packages/shared/package.json (1)</summary>

 - \`zod ^4.1.13\`
 - \`fallow ^3.25.0\` → [Updates: \`^4.0.0\`]

</details>

- [ ] <!-- manual job -->Check this box to trigger a request for Renovate to run again
`;

describe('renovate dashboard issue', () => {
    test('lists the updates that have no pull request yet', () => {
        const updates = parseWaitingUpdates(BODY);
        expect(updates).toEqual([
            {
                branch: 'renovate/docker-images',
                title: 'update docker images',
                changes: [versionChange('glitchtip/glitchtip', 'v4.2.2', 'v4.2.10')],
                needsApproval: true,
                requested: false,
            },
            {
                branch: 'renovate/major-docker-images',
                title: 'update docker images (major)',
                changes: [versionChange('redis', '7-alpine', '8-alpine')],
                needsApproval: true,
                requested: false,
            },
            {
                branch: 'renovate/fallow-4.x',
                title: 'update dependency fallow to v4',
                changes: [versionChange('fallow', '^3.25.0', '^4.0.0')],
                needsApproval: false,
                requested: true,
            },
        ]);
    });

    test('lists each package once per file', () => {
        expect(parseDependencies(BODY)).toEqual([
            {
                file: 'compose.yaml',
                name: 'redis',
                current: '7-alpine',
                updates: [versionChange('redis', '7-alpine', '8-alpine')],
            },
            {
                file: 'compose.yaml',
                name: 'glitchtip/glitchtip',
                current: 'v4.2.2',
                updates: [
                    versionChange('glitchtip/glitchtip', 'v4.2.2', 'v4.2.10'),
                    versionChange('glitchtip/glitchtip', 'v4.2.2', '7.0.3'),
                ],
            },
            { file: 'packages/shared/package.json', name: 'zod', current: '^4.1.13', updates: [] },
            {
                file: 'packages/shared/package.json',
                name: 'fallow',
                current: '^3.25.0',
                updates: [versionChange('fallow', '^3.25.0', '^4.0.0')],
            },
        ]);
    });

    test('ticks one box and changes nothing else', () => {
        const ticked = tickBranch(BODY, 'renovate/docker-images');
        const expected = BODY.replace(
            '- [ ] <!-- approve-branch=renovate/docker-images',
            '- [x] <!-- approve-branch=renovate/docker-images',
        );
        expect(ticked).toBe(expected);
    });

    test('refuses a branch that is gone, or one that already has a pull request', () => {
        expect(() => tickBranch(BODY, 'renovate/gone')).toThrow('no longer lists');
        expect(() => tickBranch(BODY, 'renovate/minor-and-patch')).toThrow('no longer lists');
    });
});

describe('ciState', () => {
    test('reads check runs and commit statuses together', () => {
        const passed = { status: 'COMPLETED', conclusion: 'SUCCESS' };
        expect(ciState([])).toBe('none');
        expect(ciState([passed, { state: 'SUCCESS' }])).toBe('passing');
        expect(ciState([passed, { status: 'IN_PROGRESS', conclusion: '' }])).toBe('pending');
        expect(ciState([passed, { state: 'PENDING' }])).toBe('pending');
        expect(ciState([{ state: 'PENDING' }, { status: 'COMPLETED', conclusion: 'FAILURE' }])).toBe(
            'failing',
        );
    });
});

test('parseAudit puts the worst package first and drops repeated advisories', () => {
    const low = { url: 'https://example.test/1', title: 'one', severity: 'low' };
    const critical = { url: 'https://example.test/2', title: 'two', severity: 'critical' };
    const packages = parseAudit(JSON.stringify({ a: [low], b: [low, critical, critical] }));
    expect(packages.map((entry) => [entry.name, entry.severity, entry.advisories.length])).toEqual([
        ['b', 'critical', 2],
        ['a', 'low', 1],
    ]);
});

describe('versionChange', () => {
    const cases = [
        ['~57.0.34', '~58.1.0', 'major', true],
        ['~57.0.33', '~57.0.34', 'patch', false],
        ['9.1.0', '9.3.1', 'minor', false],
        ['0.86.3', '0.89.1', 'minor', true],
        ['7-alpine', '8-alpine', 'major', true],
        ['v4.2.2', 'v4.2.10', 'patch', false],
        ['latest', '1.0.0', 'other', false],
    ] as const;

    test.each(cases)('%s to %s is %s', (from, to, bump, canBreak) => {
        const change = versionChange('x', from, to);
        expect([change.bump, change.canBreak]).toEqual([bump, canBreak]);
    });

    test('drops the range prefix', () => {
        const change = versionChange('expo', '~57.0.34', '~58.1.0');
        expect([change.from, change.to]).toEqual(['57.0.34', '58.1.0']);
    });
});

test('parsePullRequestChanges reads the version table', () => {
    const body = [
        '| Package | Change | Age |',
        '|---|---|---|',
        '| [@trpc/client](https://trpc.io) ([source](https://x.test)) | [`11.36.14` → `11.37.2`](https://y.test) | ![age](z) |',
        '| alpine | final | minor | `3.22` → `3.25` |',
    ].join('\n');
    expect(parsePullRequestChanges(body)).toEqual([
        versionChange('@trpc/client', '11.36.14', '11.37.2'),
        versionChange('alpine', '3.22', '3.25'),
    ]);
});

test('an update is listed once when its pull request has just opened', () => {
    const waiting = [{ branch: 'renovate/a' }, { branch: 'renovate/b' }];
    expect(withoutPullRequest(waiting, [{ branch: 'renovate/a' }])).toEqual([{ branch: 'renovate/b' }]);
});
