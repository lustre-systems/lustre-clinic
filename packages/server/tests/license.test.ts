import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, setSystemTime, test } from 'bun:test';
import { generateKeyPairSync } from 'node:crypto';
import { addDays, ERROR_CODE, grantCodeOf, instantAt, normalizeLicenseCode } from '@lustre/shared';
import { db } from '../src/db/index.ts';
import { deviceService } from '../src/modules/device/device.service.ts';
import { rawPublicKey, readLicense, signLicense } from '../src/modules/license/license.code.ts';
import { licenseVerifyingKey, useLicenseVerifyingKey } from '../src/modules/license/license.key.ts';
import {
    licenseService,
    licenseStateOn,
    setLicensingEnforced,
} from '../src/modules/license/license.service.ts';
import { appRouter } from '../src/trpc/router.ts';
import { setupDatabase, truncateAll } from './helpers/db.ts';
import { expectTrpcError, startTestServer, type TestServer } from './helpers/trpc.ts';

const TODAY = '2027-06-15';
const NOON = instantAt(TODAY, 12 * 60);

function newKey(): string {
    return generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
}

const issuer = newKey();
const stranger = newKey();
const builtIn = licenseVerifyingKey();

async function code(until: string, clinicId?: string, key = issuer): Promise<string> {
    const forClinic = clinicId ?? (await licenseService.status()).clinicId;
    return signLicense({ clinicId: forClinic, until, issuedAt: new Date() }, key);
}

let api: TestServer;

beforeAll(async () => {
    await setupDatabase();
    api = startTestServer();
    useLicenseVerifyingKey(rawPublicKey(issuer));
});

afterAll(() => {
    api.stop();
});

beforeEach(async () => {
    await truncateAll();
    setSystemTime(new Date(NOON));
    setLicensingEnforced(true);
});

afterEach(() => {
    setSystemTime();
    setLicensingEnforced(false);
});

describe('license code', () => {
    const claims = { clinicId: 'LC-4F9A', until: '2027-12-31', issuedAt: new Date('2027-01-02T03:04:05Z') };

    test('reads back what was signed, typed in any case and grouping', () => {
        const signed = signLicense(claims, issuer);
        expect(signed).toMatch(/^LUST(-[0-9A-Z]{1,4})+$/);
        const key = licenseVerifyingKey();
        expect(readLicense(signed, key)).toEqual(claims);
        expect(readLicense(signed.toLowerCase().replaceAll('-', ''), key)).toEqual(claims);
        expect(readLicense(` ${signed.replaceAll('-', ' - ')} `, key)).toEqual(claims);
    });

    test('refuses a code signed by another key, or with one character changed', () => {
        const key = licenseVerifyingKey();
        expect(readLicense(signLicense(claims, stranger), key)).toBeNull();
        const signed = signLicense(claims, issuer);
        const last = signed.at(-1) === '0' ? '1' : '0';
        expect(readLicense(`${signed.slice(0, -1)}${last}`, key)).toBeNull();
        expect(readLicense('LUST-HELLO', key)).toBeNull();
        expect(readLicense('', key)).toBeNull();
    });

    test('the built-in key is not the test key, so test codes never work on a real server', () => {
        expect(readLicense(signLicense(claims, issuer), builtIn)).toBeNull();
    });

    test('the typed key forgives misread letters', () => {
        expect(normalizeLicenseCode('lust-io0l')).toBe('1001');
        expect(normalizeLicenseCode('LUST-U')).toBeNull();
    });
});

describe('license state by day', () => {
    test('the until day is the last covered day, and ending starts 30 days out', () => {
        expect(licenseStateOn(null, TODAY)).toEqual({ state: 'missing', daysLeft: null });
        expect(licenseStateOn(addDays(TODAY, 30), TODAY)).toEqual({ state: 'active', daysLeft: 31 });
        expect(licenseStateOn(addDays(TODAY, 29), TODAY)).toEqual({ state: 'ending', daysLeft: 30 });
        expect(licenseStateOn(TODAY, TODAY)).toEqual({ state: 'ending', daysLeft: 1 });
        expect(licenseStateOn(addDays(TODAY, -1), TODAY)).toEqual({ state: 'expired', daysLeft: 0 });
    });
});

type Caller = Record<string, unknown>;

function procedureAt(caller: Caller, path: string): (input?: unknown) => Promise<unknown> {
    return path.split('.').reduce<unknown>((node, key) => (node as Caller)[key], caller) as (
        input?: unknown,
    ) => Promise<unknown>;
}

const OPEN = /^(health|release|device|license|backup|tunnel)\.|^version$/;

const SILENCING = ['reminder.dismissToday', 'reminder.resumeToday'];

function procedures(type: 'query' | 'mutation'): string[] {
    return Object.entries(appRouter._def.procedures)
        .filter(
            ([path, procedure]) =>
                !OPEN.test(path) && (procedure as { _def: { type: string } })._def.type === type,
        )
        .map(([path]) => path);
}

async function appCodeOf(call: () => Promise<unknown>): Promise<string | null> {
    try {
        await call();
        return null;
    } catch (err) {
        const cause = (err as { cause?: { code?: string } }).cause;
        return cause?.code ?? (err as { code?: string }).code ?? 'UNKNOWN';
    }
}

describe('locked: no license', () => {
    test('every clinic call is refused with LICENSE_REQUIRED', async () => {
        await expectTrpcError(ERROR_CODE.LICENSE_REQUIRED, 403, () => api.client.branch.list.query());
        await expectTrpcError(ERROR_CODE.LICENSE_REQUIRED, 403, () =>
            api.client.branch.create.mutate({ name: 'Main' }),
        );

        const caller = appRouter.createCaller({ db, token: null }) as unknown as Caller;
        for (const path of [...procedures('query'), ...procedures('mutation')]) {
            expect({ path, code: await appCodeOf(() => procedureAt(caller, path)()) }).toEqual({
                path,
                code: ERROR_CODE.LICENSE_REQUIRED,
            });
        }
    });

    test('health, version, license and device calls still answer', async () => {
        expect((await api.client.health.check.query()).ok).toBe(true);
        expect(await api.client.version.query()).toEqual({ server: 'dev', minApp: '0.0.0' });
        expect(await api.client.device.me.query()).toBeNull();

        const status = await api.client.license.status.query();
        expect(status).toMatchObject({
            state: 'missing',
            until: null,
            daysLeft: null,
            enforced: true,
            clinicName: 'Clinic',
            history: [],
        });
        expect(status.clinicId).toMatch(/^LC-[2-9A-Z]{4}$/);
        expect((await api.client.license.status.query()).clinicId).toBe(status.clinicId);
    });

    test('switched off, nothing is refused and status says so', async () => {
        setLicensingEnforced(false);
        await api.client.branch.create.mutate({ name: 'Main' });
        expect(await api.client.license.status.query()).toMatchObject({ state: 'missing', enforced: false });
    });

    test('backups stay reachable while locked', async () => {
        expect(await api.client.backup.status.query()).toBeDefined();
    });
});

describe('license.applyCode', () => {
    test('activates, unlocks, and records it', async () => {
        const status = await api.client.license.applyCode.mutate({ code: await code('2028-06-15') });

        expect(status).toMatchObject({ state: 'active', until: '2028-06-15', daysLeft: 367 });
        expect(status.history).toEqual([
            { at: new Date(NOON).toISOString(), until: '2028-06-15', kind: 'activated' },
        ]);
        await api.client.branch.create.mutate({ name: 'Main' });
        expect(await api.client.branch.list.query()).toHaveLength(1);
    });

    test('a later until extends; the same one again changes nothing', async () => {
        await licenseService.apply(await code(addDays(TODAY, 10)));
        const again = await licenseService.apply(await code(addDays(TODAY, 10)));
        expect(again.history).toHaveLength(1);
        expect(again).toMatchObject({ state: 'ending', daysLeft: 11 });

        setSystemTime(new Date(NOON + 60_000));
        const extended = await api.client.license.applyCode.mutate({ code: await code('2028-12-31') });
        expect(extended).toMatchObject({ state: 'active', until: '2028-12-31' });
        expect(extended.history.map((entry) => entry.kind)).toEqual(['extended', 'activated']);
    });

    test('each refusal has its own code', async () => {
        const apply = async (text: string) => api.client.license.applyCode.mutate({ code: text });

        await expectTrpcError(ERROR_CODE.LICENSE_MALFORMED, 400, () => apply('LUST-NOPE-NOPE'));
        await expectTrpcError(ERROR_CODE.LICENSE_MALFORMED, 400, async () =>
            apply(await code('2028-01-01', undefined, stranger)),
        );
        await expectTrpcError(ERROR_CODE.LICENSE_WRONG_CLINIC, 422, async () =>
            apply(await code('2028-01-01', 'LC-ZZZZ')),
        );
        await expectTrpcError(ERROR_CODE.LICENSE_ALREADY_EXPIRED, 422, async () =>
            apply(await code(addDays(TODAY, -1))),
        );

        await apply(await code('2028-01-01'));
        await expectTrpcError(ERROR_CODE.LICENSE_OLDER_THAN_CURRENT, 422, async () =>
            apply(await code('2027-12-31')),
        );
        expect((await api.client.license.status.query()).until).toBe('2028-01-01');
    });

    test('a code ending today is still accepted', async () => {
        expect(await licenseService.apply(await code(TODAY))).toMatchObject({ state: 'ending', daysLeft: 1 });
    });

    test('the desk phone can read the status but not apply a code', async () => {
        const grant = await deviceService.issue({ role: 'secretary', label: 'Desk' }, null);
        const { token } = await api.client.device.redeem.mutate({ code: grantCodeOf(grant.payload) ?? '' });
        const desk = api.clientAs(token);

        expect((await desk.license.status.query()).state).toBe('missing');
        await expectTrpcError(ERROR_CODE.ROLE_FORBIDDEN, 403, async () =>
            desk.license.applyCode.mutate({ code: await code('2028-01-01') }),
        );
    });
});

describe('view-only after until', () => {
    beforeEach(async () => {
        await licenseService.apply(await code(TODAY));
        await api.client.branch.create.mutate({ name: 'Main' });
    });

    test('the last minute of the until day still writes', async () => {
        setSystemTime(new Date(instantAt(TODAY, 24 * 60 - 1)));
        await api.client.branch.create.mutate({ name: 'Second' });
    });

    test('from the next day reads work and every write refuses with LICENSE_EXPIRED', async () => {
        setSystemTime(new Date(instantAt(addDays(TODAY, 1), 0)));

        expect(await api.client.branch.list.query()).toHaveLength(1);
        expect(await api.client.license.status.query()).toMatchObject({ state: 'expired', daysLeft: 0 });
        await expectTrpcError(ERROR_CODE.LICENSE_EXPIRED, 403, () =>
            api.client.branch.create.mutate({ name: 'Second' }),
        );

        const caller = appRouter.createCaller({ db, token: null }) as unknown as Caller;
        for (const path of procedures('mutation').filter((path) => !SILENCING.includes(path))) {
            expect({ path, code: await appCodeOf(() => procedureAt(caller, path)()) }).toEqual({
                path,
                code: ERROR_CODE.LICENSE_EXPIRED,
            });
        }
        for (const path of [...procedures('query'), ...SILENCING]) {
            expect({ path, code: await appCodeOf(() => procedureAt(caller, path)()) }).not.toEqual({
                path,
                code: ERROR_CODE.LICENSE_EXPIRED,
            });
        }
    });

    test('a new code lifts it', async () => {
        setSystemTime(new Date(instantAt(addDays(TODAY, 3), 9 * 60)));
        await licenseService.apply(await code(addDays(TODAY, 400)));
        await api.client.branch.create.mutate({ name: 'Second' });
    });
});
