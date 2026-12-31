import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { ERROR_CODE, grantCodeOf } from '@lustre/shared';
import { deviceService } from '../src/modules/device/device.service.ts';
import { TailscaleApi } from '../src/modules/tunnel/tailscale.ts';
import { tunnelService, useTailscale } from '../src/modules/tunnel/tunnel.service.ts';
import { setupDatabase, sql, truncateAll } from './helpers/db.ts';
import { expectTrpcError, startTestServer, type TestServer } from './helpers/trpc.ts';

const PHONE_TAG = 'tag:clinic-phone';

interface FakeDevice {
    hostname: string;
    tags: string[];
}

interface KeyRequest {
    capabilities: { devices: { create: Record<string, unknown> } };
    expirySeconds: number;
}

/** Answers the few Tailscale calls the server makes. */
function startFakeTailscale() {
    const devices = new Map<string, FakeDevice>();
    const keys = new Map<string, KeyRequest>();
    const state = { down: false };

    async function answer(request: Request): Promise<Response> {
        if (state.down) return new Response('down', { status: 503 });
        const path = new URL(request.url).pathname.replace('/api/v2', '');
        if (path === '/oauth/token') return Response.json({ access_token: 'token', expires_in: 3600 });
        if (request.headers.get('authorization') !== 'Bearer token') return new Response('', { status: 401 });

        if (path === '/tailnet/-/keys') {
            const id = `key${keys.size + 1}`;
            keys.set(id, (await request.json()) as KeyRequest);
            return Response.json({ id, key: `tskey-auth-${id}` });
        }
        const id = path.split('/').at(-1) ?? '';
        if (path.startsWith('/tailnet/-/keys/')) {
            return new Response('', { status: keys.delete(id) ? 200 : 404 });
        }
        if (request.method === 'DELETE') return new Response('', { status: devices.delete(id) ? 200 : 404 });
        const device = devices.get(id);
        return device ? Response.json(device) : new Response('', { status: 404 });
    }

    const server = Bun.serve({ port: 0, fetch: answer });
    const apiUrl = `http://localhost:${server.port}`;
    const credentials = { clientId: 'id', clientSecret: 'secret', phoneTag: PHONE_TAG, apiUrl };
    return { devices, keys, state, api: new TailscaleApi(credentials), stop: () => server.stop(true) };
}

let api: TestServer;
let tailscale: ReturnType<typeof startFakeTailscale>;

beforeAll(async () => {
    await setupDatabase();
    api = startTestServer();
});

afterAll(() => {
    api.stop();
});

beforeEach(async () => {
    await truncateAll();
    tailscale = startFakeTailscale();
    useTailscale(tailscale.api);
});

afterEach(() => {
    useTailscale(null);
    tailscale.stop();
});

function codeOf(payload: string): string {
    const code = grantCodeOf(payload);
    if (!code) throw new Error('issued payload is not a grant');
    return code;
}

async function phone(role: 'admin' | 'doctor' | 'secretary') {
    const grant = await deviceService.issue({ role, label: role }, null);
    const { token, deviceId } = await deviceService.redeem(codeOf(grant.payload));
    return { client: api.clientAs(token), token, deviceId, grantId: grant.id };
}

async function joinedPhone(nodeId: string) {
    const joining = await phone('secretary');
    const { hostname } = await joining.client.tunnel.invite.mutate();
    tailscale.devices.set(nodeId, { hostname, tags: [PHONE_TAG] });
    await joining.client.tunnel.joined.mutate({ nodeId, onlyWay: false });
    return joining;
}

async function until(met: () => boolean | Promise<boolean>): Promise<void> {
    for (let tries = 0; tries < 100; tries += 1) {
        if (await met()) return;
        await Bun.sleep(10);
    }
    throw new Error('it never happened');
}

describe('inviting a phone that already has its role', () => {
    test('gives a key that works once, for a phone only', async () => {
        const { client } = await phone('secretary');
        tailscale.keys.clear();
        const invitation = await client.tunnel.invite.mutate();

        expect(invitation.key).toStartWith('tskey-auth-');
        const [request] = [...tailscale.keys.values()];
        const create = { reusable: false, ephemeral: false, preauthorized: true, tags: [PHONE_TAG] };
        expect(request?.capabilities.devices.create).toEqual(create);
        expect(request?.expirySeconds).toBe(300);
    });

    test('refuses a phone without a role code', async () => {
        await expectTrpcError(ERROR_CODE.TUNNEL_UNAVAILABLE, 422, () => api.client.tunnel.invite.mutate());
        expect((await api.client.tunnel.state.query()).invites).toBe(false);
    });

    test('a server without credentials offers nothing', async () => {
        const { client } = await phone('secretary');
        useTailscale(null);
        expect(await client.tunnel.state.query()).toEqual({ invites: false, nodeId: null, enabled: false });
        await expectTrpcError(ERROR_CODE.TUNNEL_UNAVAILABLE, 422, () => client.tunnel.invite.mutate());
    });
});

describe('joining', () => {
    test('is remembered, and stays off until it is switched on', async () => {
        const { client, deviceId } = await joinedPhone('node1');
        expect(await client.tunnel.state.query()).toEqual({ invites: true, nodeId: 'node1', enabled: false });

        await tunnelService.setEnabled(deviceId, true);
        expect((await client.tunnel.state.query()).enabled).toBe(true);
    });

    test('is on at once for a phone with no other way in', async () => {
        const { client } = await phone('secretary');
        const { hostname } = await client.tunnel.invite.mutate();
        tailscale.devices.set('node1', { hostname, tags: [PHONE_TAG] });
        await client.tunnel.joined.mutate({ nodeId: 'node1', onlyWay: true });
        expect((await client.tunnel.state.query()).enabled).toBe(true);
    });

    test('a phone cannot claim the server or another phone', async () => {
        await joinedPhone('node1');
        const thief = await phone('secretary');
        const { hostname } = await thief.client.tunnel.invite.mutate();
        tailscale.devices.set('server', { hostname, tags: ['tag:clinic-server'] });

        for (const nodeId of ['node1', 'server', 'unknown']) {
            expect(await thief.client.tunnel.joined.mutate({ nodeId, onlyWay: false })).toBe(false);
        }
        expect((await thief.client.tunnel.state.query()).nodeId).toBeNull();
    });

    test('Tailscale being down is not taken for "not this phone"', async () => {
        const { client } = await phone('secretary');
        tailscale.state.down = true;
        await expectTrpcError(ERROR_CODE.TUNNEL_UNAVAILABLE, 422, () =>
            client.tunnel.joined.mutate({ nodeId: 'node1', onlyWay: false }),
        );
    });

    test('joining again removes the device it replaces', async () => {
        const { client } = await joinedPhone('node1');
        const { hostname } = await client.tunnel.invite.mutate();
        tailscale.devices.set('node2', { hostname, tags: [PHONE_TAG] });
        await client.tunnel.joined.mutate({ nodeId: 'node2', onlyWay: false });

        await tunnelService.removeQueued();
        expect([...tailscale.devices.keys()]).toEqual(['node2']);
    });
});

describe('taking a role away', () => {
    test('removes the phone from the tailnet', async () => {
        const admin = await phone('admin');
        const { grantId } = await joinedPhone('node1');
        await admin.client.device.revoke.mutate({ grantId });
        await tunnelService.removeQueued();
        expect(tailscale.devices.has('node1')).toBe(false);
    });

    test('is retried when Tailscale is out of reach, and Lustre refuses the phone meanwhile', async () => {
        const admin = await phone('admin');
        const { client, grantId } = await joinedPhone('node1');
        tailscale.state.down = true;
        await admin.client.device.revoke.mutate({ grantId });
        await expectTrpcError(ERROR_CODE.DEVICE_REVOKED, 401, () => client.tunnel.state.query());
        await tunnelService.removeQueued();
        expect(tailscale.devices.has('node1')).toBe(true);

        tailscale.state.down = false;
        await tunnelService.removeQueued();
        expect(tailscale.devices.has('node1')).toBe(false);
        expect(await sql`SELECT * FROM tailnet_removals`).toHaveLength(0);
    });

    test('changing role keeps the phone on the tailnet', async () => {
        const { token, deviceId } = await joinedPhone('node1');
        await tunnelService.setEnabled(deviceId, true);
        const grant = await deviceService.issue({ role: 'doctor', label: 'Doctor' }, null);
        const changed = await deviceService.redeem(codeOf(grant.payload), token);

        const state = await api.clientAs(changed.token).tunnel.state.query();
        expect(state).toEqual({ invites: true, nodeId: 'node1', enabled: true });
        await tunnelService.removeQueued();
        expect(tailscale.devices.has('node1')).toBe(true);
    });
});

describe('role codes', () => {
    test('carry a key that lives as long as the code', async () => {
        const admin = await phone('admin');
        tailscale.keys.clear();
        const issued = await admin.client.device.issue.mutate({ role: 'doctor', label: 'Doctor' });
        expect(issued.tailnetKey).toStartWith('tskey-auth-');
        const [request] = [...tailscale.keys.values()];
        expect(request?.expirySeconds).toBe(30 * 60);
    });

    test('withdrawing an unused code cancels its key', async () => {
        const admin = await phone('admin');
        const issued = await admin.client.device.issue.mutate({ role: 'doctor', label: 'Doctor' });
        const before = tailscale.keys.size;
        await admin.client.device.revoke.mutate({ grantId: issued.id });
        await until(() => tailscale.keys.size === before - 1);
    });

    test('are still made when Tailscale is out of reach', async () => {
        const admin = await phone('admin');
        tailscale.state.down = true;
        const issued = await admin.client.device.issue.mutate({ role: 'doctor', label: 'Doctor' });
        expect(issued.tailnetKey).toBeNull();
        expect(codeOf(issued.payload)).toBeTruthy();
    });
});

test('switching every phone on skips one that has not proved it works', async () => {
    const ready = await joinedPhone('node1');
    const failing = await joinedPhone('node2');
    await ready.client.tunnel.report.mutate({ works: true, route: 'app', tailscaleApp: true });
    await failing.client.tunnel.report.mutate({ works: false, route: 'app', tailscaleApp: true });
    await tunnelService.setAllEnabled(true);
    expect((await ready.client.tunnel.state.query()).enabled).toBe(true);
    expect((await failing.client.tunnel.state.query()).enabled).toBe(false);
});

test('the dashboard sees what each phone reported', async () => {
    const { client, deviceId } = await joinedPhone('node1');
    const report = { works: true, route: 'app', tailscaleApp: true } as const;
    await client.tunnel.report.mutate(report);

    const [seen] = await tunnelService.phones();
    expect(seen).toMatchObject({ deviceId, label: 'secretary', joined: true, enabled: false, report });
    expect(seen?.reportedAt).toBeInstanceOf(Date);
});

describe('a phone that switched its tunnel off by itself', () => {
    test('stays off, is shown, and is not switched on with the rest', async () => {
        const { client, deviceId } = await joinedPhone('node1');
        await client.tunnel.report.mutate({ works: true, route: 'app', tailscaleApp: true });
        await tunnelService.setEnabled(deviceId, true);
        await client.tunnel.rolledBack.mutate({ reason: 'unreachable' });
        await tunnelService.setAllEnabled(true);

        expect((await client.tunnel.state.query()).enabled).toBe(false);
        const [seen] = await tunnelService.phones();
        expect(seen?.rollback?.reason).toBe('unreachable');
        expect(seen?.days[0]?.rollbacks).toBe(1);
    });

    test('joins afresh when its place on the tailnet was deleted, and only then', async () => {
        const { client } = await joinedPhone('node1');
        await client.tunnel.rolledBack.mutate({ reason: 'unreachable' });
        expect((await client.tunnel.state.query()).nodeId).toBe('node1');

        tailscale.devices.delete('node1');
        await client.tunnel.rolledBack.mutate({ reason: 'unreachable' });
        expect((await client.tunnel.state.query()).nodeId).toBeNull();
    });

    test('starts clean when the operator switches it on again', async () => {
        const { client, deviceId } = await joinedPhone('node1');
        await client.tunnel.rolledBack.mutate({ reason: 'crashed' });
        await tunnelService.setEnabled(deviceId, true);
        const [seen] = await tunnelService.phones();
        expect(seen).toMatchObject({ enabled: true, rollback: null });
    });
});

describe('the count of a day', () => {
    const counts = { worked: 10, failed: 1, offline: 2, fallbacks: 3, slowestMs: 900 };

    test('adds up, and keeps the slowest', async () => {
        const { client } = await joinedPhone('node1');
        await client.tunnel.count.mutate(counts);
        await client.tunnel.count.mutate({ ...counts, slowestMs: 400 });
        const [seen] = await tunnelService.phones();
        expect(seen?.days).toHaveLength(1);
        expect(seen?.days[0]).toMatchObject({
            worked: 20,
            failed: 2,
            offline: 4,
            fallbacks: 6,
            slowestMs: 900,
        });
    });

    test('follows a phone that changes role, and goes with one that loses it', async () => {
        const admin = await phone('admin');
        const { client, token } = await joinedPhone('node1');
        await client.tunnel.count.mutate(counts);
        const grant = await deviceService.issue({ role: 'doctor', label: 'Doctor' }, null);
        await deviceService.redeem(codeOf(grant.payload), token);
        const seen = await tunnelService.phones();
        expect(seen.find(({ role }) => role === 'doctor')?.days[0]?.worked).toBe(10);

        await admin.client.device.revoke.mutate({ grantId: grant.id });
        await deviceService.issue({ role: 'doctor', label: 'Doctor' }, null);
        expect(await sql`SELECT * FROM tunnel_days`).toHaveLength(0);
    });
});
