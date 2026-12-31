import { describe, expect, test } from 'bun:test';
import type { TunnelReport } from '@lustre/shared';
import type { TunnelInvitation, TunnelStatus } from '../../modules/lustre-tunnel';
import { clinicIsOpen } from './rest';
import { createTunnelSync } from './sync';

const INVITATION: TunnelInvitation = { key: 'key', hostname: 'lustre-abc', controlUrl: '' };
const URL = 'http://100.1.1.1:3000/trpc/health.check';

function setUp(options: { nodeId?: string; tailscaleApp?: boolean; reaches?: boolean } = {}) {
    const calls: string[] = [];
    const reports: TunnelReport[] = [];
    const clock = { now: 1_000_000 };
    const status: TunnelStatus = {
        nodeId: options.nodeId ?? null,
        enabled: false,
        carriesTraffic: false,
        tailscaleApp: options.tailscaleApp ?? true,
        rolledBack: null,
    };
    const wanted = { invites: true, nodeId: null as string | null, enabled: false };
    const server = { ownNode: true, joinedFails: false, joinFails: false, rollbackFails: false };

    const phone = {
        status: () => ({ ...status }),
        async join() {
            calls.push('join');
            if (server.joinFails) throw new Error('refused');
            status.nodeId = 'new';
            return 'new';
        },
        async reaches() {
            calls.push('reaches');
            return options.reaches ?? true;
        },
        async setEnabled(on: boolean) {
            calls.push(`enabled ${on}`);
            status.enabled = on;
            status.carriesTraffic = on;
        },
        rollbackHeard() {
            status.rolledBack = null;
        },
    };
    const api = {
        state: async () => ({ ...wanted }),
        async invite() {
            calls.push('invite');
            return INVITATION;
        },
        async joined({ nodeId, onlyWay }: { nodeId: string; onlyWay: boolean }) {
            calls.push(`joined ${nodeId}`);
            if (server.joinedFails) throw new Error('no answer');
            if (!server.ownNode && nodeId !== 'new') return false;
            wanted.nodeId = nodeId;
            wanted.enabled ||= onlyWay;
            return true;
        },
        async report(report: TunnelReport) {
            reports.push(report);
        },
        async rolledBack(reason: string) {
            calls.push(`rolled back ${reason}`);
            if (server.rollbackFails) throw new Error('no answer');
            wanted.enabled = false;
        },
    };
    const sync = createTunnelSync(phone, api, () => clock.now);
    return { sync: () => sync(URL), calls, reports, clock, status, wanted, server };
}

describe('a phone that updated to an app with the tunnel', () => {
    test('joins by itself, checks it, and leaves it off', async () => {
        const { sync, calls, reports, status } = setUp();
        await sync();
        expect(calls).toEqual(['invite', 'join', 'joined new', 'reaches']);
        expect(status.enabled).toBe(false);
        expect(reports).toEqual([{ works: true, route: 'app', tailscaleApp: true }]);
    });

    test('does nothing more the next time', async () => {
        const { sync, calls, reports } = setUp();
        await sync();
        calls.length = 0;
        await sync();
        expect(calls).toEqual([]);
        expect(reports).toHaveLength(1);
    });

    test('follows the switch both ways and says which way it goes', async () => {
        const { sync, reports, wanted, status } = setUp();
        await sync();
        wanted.enabled = true;
        await sync();
        expect(status.enabled).toBe(true);
        expect(reports.at(-1)?.route).toBe('tunnel');
        wanted.enabled = false;
        await sync();
        expect(status.enabled).toBe(false);
        expect(reports.at(-1)?.route).toBe('app');
    });

    test('a server without credentials changes nothing', async () => {
        const { sync, calls, wanted } = setUp();
        wanted.invites = false;
        await sync();
        expect(calls).toEqual([]);
    });
});

describe('when something fails', () => {
    test('a join that failed waits before the next try', async () => {
        const { sync, calls, clock, server } = setUp();
        server.joinFails = true;
        await expect(sync()).rejects.toThrow();
        calls.length = 0;
        await sync();
        expect(calls).toEqual([]);
        clock.now += 11 * 60_000;
        await expect(sync()).rejects.toThrow();
        expect(calls).toEqual(['invite', 'join']);
    });

    test('an unanswered call never makes the phone give up its place', async () => {
        const { sync, calls, server, status } = setUp({ nodeId: 'mine' });
        server.joinedFails = true;
        await expect(sync()).rejects.toThrow();
        expect(calls).toEqual(['joined mine']);
        expect(status.nodeId).toBe('mine');
    });

    test('a place that was removed is replaced', async () => {
        const { sync, calls, server } = setUp({ nodeId: 'removed' });
        server.ownNode = false;
        await sync();
        expect(calls).toEqual(['joined removed', 'invite', 'join', 'joined new', 'reaches']);
    });

    test('a tunnel that does not work is reported, and not tried all day', async () => {
        const { sync, calls, reports } = setUp({ reaches: false });
        await sync();
        await sync();
        expect(reports).toEqual([{ works: false, route: 'app', tailscaleApp: true }]);
        expect(calls.filter((call) => call === 'reaches')).toHaveLength(1);
    });
});

describe('a phone that rolled its tunnel back', () => {
    test('tells the server first, and stays off', async () => {
        const { sync, calls, status, wanted } = setUp();
        await sync();
        wanted.enabled = true;
        status.rolledBack = 'unreachable';
        calls.length = 0;
        await sync();
        expect(calls[0]).toBe('rolled back unreachable');
        expect(status).toMatchObject({ enabled: false, rolledBack: null });
    });

    test('is not switched on again while the server has not heard', async () => {
        const { sync, status, wanted, server } = setUp();
        await sync();
        wanted.enabled = true;
        status.rolledBack = 'crashed';
        server.rollbackFails = true;
        await expect(sync()).rejects.toThrow();
        expect(status).toMatchObject({ enabled: false, rolledBack: 'crashed' });
    });
});

test('a phone without the Tailscale app uses the tunnel at once', async () => {
    const { sync, calls, status } = setUp({ nodeId: 'scanned', tailscaleApp: false });
    await sync();
    expect(calls.slice(0, 2)).toEqual(['enabled true', 'joined scanned']);
    expect(status.enabled).toBe(true);
});

describe('whether the clinic is open', () => {
    // Cairo is UTC+2 in December. 2026-12-30 is a Wednesday.
    const schedule = [{ weekday: 3, opensAt: '10:00', closesAt: '20:00' }];

    test('covers an hour either side', () => {
        expect(clinicIsOpen(schedule, new Date('2026-12-30T07:00:00Z'))).toBe(true);
        expect(clinicIsOpen(schedule, new Date('2026-12-30T06:59:00Z'))).toBe(false);
        expect(clinicIsOpen(schedule, new Date('2026-12-30T18:59:00Z'))).toBe(true);
        expect(clinicIsOpen(schedule, new Date('2026-12-30T19:00:00Z'))).toBe(false);
    });

    test('is false on a day off, and true for a clinic with no hours set', () => {
        expect(clinicIsOpen(schedule, new Date('2026-12-31T12:00:00Z'))).toBe(false);
        expect(clinicIsOpen([], new Date('2026-12-31T12:00:00Z'))).toBe(true);
    });
});
