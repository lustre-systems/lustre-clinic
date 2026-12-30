import { describe, expect, test } from 'bun:test';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deployBlockers } from '../server/deploy/blockers.ts';
import { parseChangelog, pendingEntries } from '../server/deploy/changelog.ts';
import { jobStatus, readableLog, readLog, startJob } from '../server/deploy/job.ts';
import { writePasswordFile } from '../server/deploy/password.ts';
import { parseNext } from '../server/deploy/versions.ts';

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
        const sections = parseChangelog(source.join('\n'));
        expect(pendingEntries(sections, '1.0.0')).toEqual(['One goes on', 'Two']);
    });

    test('entries already cut for a version that was never tagged', () => {
        const cut = source.toSpliced(2, 0, '## [1.0.1] - x');
        const sections = parseChangelog(cut.join('\n'));
        expect(pendingEntries(sections, '1.0.0')).toEqual(['One goes on', 'Two']);
    });
});

describe('blockers', () => {
    test('a clean main with entries and one clinic can ship', () => {
        expect(deployBlockers({ checkout: CHECKOUT, clinics: 1, entries: 1 })).toEqual([]);
    });

    test('everything bun ship would stop on', () => {
        const checkout = { ...CHECKOUT, branch: 'other', dirty: true };
        expect(deployBlockers({ checkout, clinics: 2, entries: 0 })).toHaveLength(4);
    });

    test('a released commit can be sent again whatever the changelog says', () => {
        const checkout = { ...CHECKOUT, released: true };
        expect(deployBlockers({ checkout, clinics: 1, entries: 0 })).toEqual([]);
    });
});

test('parseNext reads the number, or why there is none', () => {
    expect(parseNext('patch', '1.13.2\n', '')).toEqual({ kind: 'patch', version: '1.13.2', refusal: null });
    const native = parseNext('patch', '', 'release: this code is runtime a: something native changed, so …');
    expect(native.version).toBeNull();
    expect(native.refusal).toContain('new APK');
    expect(parseNext('apk', '', 'release: broken\n').refusal).toBe('broken');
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
        const saved = { ...job, action: 'patch' as const, version: '1.0.1', startedAt: 0 };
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
        const saved = { ...job, action: 'patch' as const, version: '1.0.1', startedAt: 0 };
        expect(await jobStatus(saved)).toBe('interrupted');
    });
});
