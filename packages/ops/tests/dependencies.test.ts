import { describe, expect, test } from 'bun:test';
import { parseAudit } from '../server/dependencies/audit.ts';
import { ciState } from '../server/dependencies/github.ts';
import { parseDependencies, parseWaitingUpdates, tickBranch } from '../server/dependencies/renovate.ts';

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
                packages: ['alpine', 'glitchtip/glitchtip'],
                major: false,
                needsApproval: true,
                requested: false,
            },
            {
                branch: 'renovate/major-docker-images',
                title: 'update docker images (major)',
                packages: ['redis'],
                major: true,
                needsApproval: true,
                requested: false,
            },
            {
                branch: 'renovate/fallow-4.x',
                title: 'update dependency fallow to v4',
                packages: [],
                major: true,
                needsApproval: false,
                requested: true,
            },
        ]);
    });

    test('lists each package once per file', () => {
        expect(parseDependencies(BODY)).toEqual([
            { file: 'compose.yaml', name: 'redis', current: '7-alpine', updates: ['8-alpine'] },
            {
                file: 'compose.yaml',
                name: 'glitchtip/glitchtip',
                current: 'v4.2.2',
                updates: ['v4.2.10', '7.0.3'],
            },
            { file: 'packages/shared/package.json', name: 'zod', current: '^4.1.13', updates: [] },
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
