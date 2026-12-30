import { describe, expect, test } from 'bun:test';
import { parseDetails, parseLicense } from '../server/clinics/details.ts';
import { toClinics } from '../server/clinics/inventory.ts';
import { describeMigration, newestRelease } from '../server/clinics/release.ts';
import { ClinicStore } from '../server/clinics/store.ts';
import { assertLocalRequest } from '../server/guard.ts';

const VARS = { ansible_user: 'op', lustre_stacks: [{ name: 'prod', api_port: 3000 }] };

test('every inventory host is a clinic', () => {
    const hosts = { one: { ansible_host: '100.0.0.1' }, two: { ansible_host: '100.0.0.2' } };
    const clinics = toClinics({ hosts, vars: VARS });
    expect(clinics.map((clinic) => clinic.id)).toEqual(['one', 'two']);
    expect(clinics[1]).toEqual({
        id: 'two',
        apiUrl: 'http://100.0.0.2:3000',
        sshHost: 'op@100.0.0.2',
        stackDir: '/opt/lustre-prod',
    });
});

describe('details read over SSH', () => {
    test('a healthy clinic', () => {
        const output = [
            '@@backup',
            '{"at":"2026-12-30T10:19:44.235Z","file":"lustre.dump","bytes":155447}',
            '@@offsite',
            '',
            '@@license',
            'Clinic LC-4F9A: active, until 2027-12-31.',
            '@@disk',
            '/dev/mapper/root   224551556 9136564 203935544       5% /',
        ].join('\n');
        expect(parseDetails(output, 1)).toEqual({
            readAt: 1,
            lastBackup: { at: '2026-12-30T10:19:44.235Z', bytes: 155447 },
            driveSignInNeededSince: null,
            license: { clinicId: 'LC-4F9A', state: 'active', until: '2027-12-31', enforced: true },
            diskUsedPercent: 5,
        });
    });

    test('a clinic with no backup and a server that is down', () => {
        const details = parseDetails('@@backup\n\n@@offsite\n\n@@license\n\n@@disk\n', 1);
        expect(details.lastBackup).toBeNull();
        expect(details.license).toBeNull();
        expect(details.diskUsedPercent).toBeNull();
    });

    test('a license that is missing while licensing is off', () => {
        const license = parseLicense('Clinic LC-4F9A: missing (licensing is switched off on this server).');
        expect(license).toEqual({ clinicId: 'LC-4F9A', state: 'missing', until: null, enforced: false });
    });
});

test('newestRelease skips the unreleased section', () => {
    expect(newestRelease('# Changelog\n\n## [Unreleased]\n\n## [1.13.1] - 2026-12-18\n')).toBe('1.13.1');
});

test('describeMigration counts what the clinic has not run', () => {
    const migrations = [
        { name: '0000_a', hash: 'a' },
        { name: '0001_b', hash: 'b' },
    ];
    expect(describeMigration('a', migrations)).toEqual({ name: '0000_a', behind: 1 });
    expect(describeMigration('unknown', migrations)).toEqual({ name: null, behind: null });
});

test('the store keeps clinics apart and remembers the last answer of an offline one', () => {
    const store = new ClinicStore(':memory:');
    const now = Date.now();
    store.addCheck('one', { checkedAt: now, status: 'online', serverVersion: '1.0.0', migration: 'a' });
    store.addCheck('one', { checkedAt: now + 1, status: 'offline', serverVersion: null, migration: null });
    store.addCheck('two', { checkedAt: now + 2, status: 'online', serverVersion: '2.0.0', migration: 'b' });

    expect(store.recentChecks('one', 10).map((check) => check.status)).toEqual(['offline', 'online']);
    expect(store.lastAnswer('one')?.serverVersion).toBe('1.0.0');
    expect(store.details('one')).toBeNull();
});

test('only pages served by this app may call it', () => {
    const local = new Headers({ host: 'localhost:4700', origin: 'http://localhost:4700' });
    const rebound = new Headers({ host: 'evil.test:4700' });
    const crossSite = new Headers({ host: 'localhost:4700', origin: 'https://evil.test' });
    expect(() => assertLocalRequest(local)).not.toThrow();
    expect(() => assertLocalRequest(rebound)).toThrow('Unknown host');
    expect(() => assertLocalRequest(crossSite)).toThrow('Unknown origin');
});
