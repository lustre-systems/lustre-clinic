import { describe, expect, test } from 'bun:test';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deployBlockers, retryBlockers } from '../server/deploy/blockers.ts';
import { cutVersion, filledGroups, parseChangelog, pendingSections } from '../server/deploy/changelog.ts';
import { customRefusal } from '../server/deploy/customVersion.ts';
import { jobStatus, readableLog, readLog, startJob } from '../server/deploy/job.ts';
import { shipArgs } from '../server/deploy/kinds.ts';
import { writePasswordFile } from '../server/deploy/password.ts';
import { onlyCutVersion, optionsFrom, parseNext } from '../server/deploy/versions.ts';

const CHECKOUT = { commit: 'abc', branch: 'main', dirty: false, lastRelease: '1.0.0', released: false };

describe('what the next deploy brings', () => {
    const source = [
        '# Changelog',
        '## [Unreleased]',
        '',
        '- One',
        '  goes on',
        '- Two',
        '## [1.0.0] - x',
        '- Old',
    ];

    test('the unreleased entries', () => {
        const pending = pendingSections(parseChangelog(source.join('\n')), '1.0.0');
        expect(pending).toEqual([
            { name: 'Unreleased', groups: [{ title: null, entries: ['One goes on', 'Two'] }] },
        ]);
        expect(cutVersion(pending)).toBeNull();
    });

    test('keeps the subheadings', () => {
        const text = '## [Unreleased]\n\n### Stats\n\n- One\n\n### Empty\n\n### Fixed\n\n- Two\n';
        const [section] = parseChangelog(text);
        const groups = section ? filledGroups(section) : [];
        expect(groups).toEqual([
            { title: 'Stats', entries: ['One'] },
            { title: 'Fixed', entries: ['Two'] },
        ]);
    });

    test('entries already cut for a version that was never tagged', () => {
        const cut = source.toSpliced(2, 0, '## [1.0.1] - x');
        const pending = pendingSections(parseChangelog(cut.join('\n')), '1.0.0');
        expect(pending).toEqual([
            { name: '1.0.1', groups: [{ title: null, entries: ['One goes on', 'Two'] }] },
        ]);
        expect(cutVersion(pending)).toBe('1.0.1');
    });

    test('a changelog cut for one version ships only as that version', () => {
        const patch = { bump: 'patch' as const, version: '1.0.1', refusal: null };
        const major = { bump: 'major' as const, version: '2.0.0', refusal: null };
        expect(onlyCutVersion(patch, '1.0.1')).toEqual(patch);
        expect(onlyCutVersion(major, '1.0.1').version).toBeNull();
        expect(onlyCutVersion(major, null)).toEqual(major);
    });
});

describe('blockers', () => {
    test('a clean main with entries and one clinic can ship', () => {
        expect(deployBlockers({ checkout: CHECKOUT, clinics: 1, changes: 1 })).toEqual([]);
    });

    test('everything bun ship would stop on', () => {
        const checkout = { ...CHECKOUT, branch: 'other', dirty: true };
        expect(deployBlockers({ checkout, clinics: 2, changes: 0 })).toHaveLength(4);
    });

    test('a released commit with uncommitted changes cannot be sent again', () => {
        const checkout = { ...CHECKOUT, released: true, dirty: true };
        expect(retryBlockers(checkout, 1)).toHaveLength(1);
        expect(deployBlockers({ checkout, clinics: 1, changes: 1 })).toHaveLength(1);
    });

    test('a released commit can be sent again whatever the changelog says', () => {
        const checkout = { ...CHECKOUT, released: true };
        expect(deployBlockers({ checkout, clinics: 1, changes: 0 })).toEqual([]);
    });
});

test('parseNext reads the number, or why there is none', () => {
    expect(parseNext('1.13.2\n', '')).toEqual({ version: '1.13.2', refusal: null, needsApk: false });
    const native = parseNext('', 'release: this code is runtime a: something native changed, so …');
    expect(native).toMatchObject({ version: null, needsApk: true });
    expect(parseNext('', 'release: broken\n')).toEqual({ version: null, refusal: 'broken', needsApk: false });
});

test('every version is on offer, counted from the next patch', () => {
    const versions = optionsFrom({ version: '1.13.2', refusal: null }).map((option) => option.version);
    expect(versions).toEqual(['1.13.2', '1.14.0', '2.0.0']);
    const refused = optionsFrom({ version: null, refusal: 'broken' });
    expect(refused.map((option) => option.refusal)).toEqual(['broken', 'broken', 'broken']);
});

test('a custom version is a plain number no lower than the next patch', () => {
    const limits = { lowest: '1.13.2', cut: null };
    expect(customRefusal('1.20.0', limits)).toBeNull();
    expect(customRefusal('1.13.2', limits)).toBeNull();
    expect(customRefusal('1.13.1', limits)).toContain('1.13.2 or higher');
    expect(customRefusal('v1.20.0', limits)).toContain('three numbers');
    expect(customRefusal('1.20', limits)).toContain('three numbers');
    expect(customRefusal('1.20.0', { ...limits, cut: '1.14.0' })).toContain('already cut');
    expect(customRefusal('1.20.0', { lowest: null, cut: null })).not.toBeNull();
});

test('the version, the APK and force are separate flags of bun ship', () => {
    expect(shipArgs({ bump: 'patch', apk: true, force: true }, '1.13.2')).toEqual([
        '--patch',
        '--apk',
        '--force',
    ]);
    expect(shipArgs({ bump: 'major', apk: false, force: false }, '2.0.0')).toEqual(['--major']);
    const custom = { bump: 'custom' as const, apk: false, force: false };
    expect(shipArgs(custom, '1.20.0')).toEqual(['--version=1.20.0']);
    expect(shipArgs(null, '1.13.1')).toEqual(['deploy']);
});

test('readableLog drops colors and keeps the last write to a line', () => {
    expect(readableLog('\u001b[33mhi\u001b[0m\n1 MB\r2 MB\r3 MB\ndone\r\n')).toBe('hi\n3 MB\ndone');
});

describe('a deploy job', () => {
    async function finish(command: string[]) {
        const directory = mkdtempSync(join(tmpdir(), 'ops-deploy-'));
        const secretPath = await writePasswordFile('hunter2');
        const env = { ...process.env, SECRET: secretPath };
        const { ended, ...job } = startJob({ command, directory, env, secretPath });
        const saved = { ...job, secretPath, release: null, version: '1.0.1', startedAt: 0 };
        const during = await jobStatus(saved);
        await ended;
        const status = await jobStatus(saved);
        const log = await readLog(job.logPath);
        return { during, status, log, secretLeft: existsSync(secretPath) };
    }

    test('gets the password file, which is gone afterwards', async () => {
        const result = await finish(['bash', '-c', 'sleep 0.3; wc -c < "$SECRET"']);
        expect(result).toEqual({ during: 'running', status: 'succeeded', log: '8', secretLeft: false });
    });

    test('reports a failure', async () => {
        const result = await finish(['bash', '-c', 'sleep 0.3; echo no >&2; exit 3']);
        expect(result).toEqual({ during: 'running', status: 'failed', log: 'no', secretLeft: false });
    });

    test('killed before its end is interrupted', async () => {
        const directory = mkdtempSync(join(tmpdir(), 'ops-deploy-'));
        const command = ['sleep', '20'];
        const { ended, ...job } = startJob({ command, directory, env: process.env, secretPath: null });
        process.kill(-job.pid, 'SIGKILL');
        await ended;
        const base = { secretPath: null, release: null, version: '1.0.1', startedAt: 0 };
        const saved = { ...job, ...base };
        expect(await jobStatus(saved)).toBe('interrupted');
    });
});
