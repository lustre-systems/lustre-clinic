import { describe, expect, test } from 'bun:test';
import { checkTunnel, emptyMemory, type WatchedTunnel } from './watch';

const URL = 'http://100.1.1.1:3000/trpc/health.check';
const MINUTE = 60_000;

function setUp() {
    const world = {
        tunnel: true,
        tailscale: true,
        enabled: true,
        switchedOffMidCheck: false,
        now: 1_000_000,
    };
    const calls: string[] = [];
    let memory = emptyMemory();
    const phone: WatchedTunnel = {
        status: () => ({
            nodeId: 'mine',
            enabled: world.enabled,
            carriesTraffic: world.enabled,
            tailscaleApp: world.tailscale,
            rolledBack: null,
        }),
        reaches: async () => {
            if (world.switchedOffMidCheck) world.enabled = false;
            return world.tunnel && world.enabled;
        },
        reachesDirectly: async () => world.tailscale,
        stepAside: () => {
            calls.push('step aside');
        },
        takeFallbacks: () => 0,
        rollBack: async (reason) => {
            calls.push(`roll back ${reason}`);
            world.enabled = false;
        },
    };
    async function check() {
        const checked = await checkTunnel(phone, memory, URL, () => world.now);
        memory = checked.memory;
        world.now += MINUTE;
        return checked.result;
    }
    return { world, calls, check, memory: () => memory };
}

describe('a tunnel that fails while Tailscale works', () => {
    test('steps aside at once and switches itself off when it lasts', async () => {
        const { world, calls, check } = setUp();
        world.tunnel = false;
        const results: string[] = [];
        for (let minute = 0; minute < 6; minute += 1) results.push(await check());
        expect(results).toEqual(['failed', 'failed', 'failed', 'failed', 'failed', 'rolled back']);
        expect(calls[0]).toBe('step aside');
        expect(calls.at(-1)).toBe('roll back unreachable');
        expect(await check()).toBe('unused');
    });

    test('is given another chance by one check that works', async () => {
        const { world, calls, check } = setUp();
        for (let round = 0; round < 4; round += 1) {
            world.tunnel = false;
            for (let minute = 0; minute < 4; minute += 1) await check();
            world.tunnel = true;
            await check();
        }
        expect(calls).not.toContain('roll back unreachable');
    });

    test('is not judged on one long gap between two checks', async () => {
        const { world, calls, check } = setUp();
        world.tunnel = false;
        await check();
        world.now += 60 * MINUTE;
        await check();
        expect(calls).not.toContain('roll back unreachable');
    });
});

test('being switched off during a check is not a failure', async () => {
    const { world, calls, check, memory } = setUp();
    world.switchedOffMidCheck = true;
    expect(await check()).toBe('unused');
    expect(calls).toEqual([]);
    expect(memory().counts.failed).toBe(0);
});

test('no internet, or no Tailscale app to go back to, never switches it off', async () => {
    const { world, calls, check, memory } = setUp();
    world.tunnel = false;
    world.tailscale = false;
    for (let minute = 0; minute < 30; minute += 1) expect(await check()).toBe('offline');
    expect(calls).toEqual([]);
    expect(memory().counts).toMatchObject({ worked: 0, failed: 0, offline: 30 });
});
