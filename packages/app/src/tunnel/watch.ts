import type { TunnelCounts, TunnelRollback } from '@lustre/shared';
import type { TunnelStatus } from '../../modules/lustre-tunnel';

const CHECK_TIMEOUT_MS = 5_000;
// Weak signal fails a check now and then, and Tailscale carries the app meanwhile,
// so there is time to be sure before switching the tunnel off for good.
const GIVE_UP_AFTER_MS = 5 * 60_000;
const GIVE_UP_AFTER_CHECKS = 4;

/** The native side, as much of it as this needs. */
export interface WatchedTunnel {
    status(): TunnelStatus;
    reaches(url: string, timeoutMs: number): Promise<boolean>;
    reachesDirectly(url: string, timeoutMs: number): Promise<boolean>;
    stepAside(): void;
    takeFallbacks(): number;
    rollBack(reason: TunnelRollback): Promise<void>;
}

/** Kept across restarts: a phone opened for half a minute at a time must still notice. */
export interface WatchMemory {
    failingSince: number | null;
    failedChecks: number;
    counts: TunnelCounts;
}

export type WatchResult = 'unused' | 'worked' | 'failed' | 'offline' | 'rolled back';

export function emptyCounts(): TunnelCounts {
    return { worked: 0, failed: 0, offline: 0, fallbacks: 0, slowestMs: 0 };
}

export function emptyMemory(): WatchMemory {
    return { failingSince: null, failedChecks: 0, counts: emptyCounts() };
}

export function hasCounts(counts: TunnelCounts): boolean {
    return counts.worked + counts.failed + counts.offline + counts.fallbacks > 0;
}

/**
 * Checks the tunnel while it is in use. When it fails and the Tailscale app gets
 * through, requests go that way at once; when that lasts, the phone switches the
 * tunnel off. It decides alone, since a cut-off phone cannot be told to.
 */
export async function checkTunnel(
    phone: WatchedTunnel,
    memory: WatchMemory,
    healthUrl: string,
    now: () => number = Date.now,
): Promise<{ result: WatchResult; memory: WatchMemory }> {
    if (!phone.status().enabled)
        return { result: 'unused', memory: { ...emptyMemory(), counts: memory.counts } };

    const startedAt = now();
    const works = await phone.reaches(healthUrl, CHECK_TIMEOUT_MS);
    const tookMs = now() - startedAt;
    const counts = { ...memory.counts, fallbacks: memory.counts.fallbacks + phone.takeFallbacks() };
    if (works) {
        counts.worked += 1;
        counts.slowestMs = Math.max(counts.slowestMs, tookMs);
        return { result: 'worked', memory: { ...emptyMemory(), counts } };
    }

    const tailscaleWorks = await phone.reachesDirectly(healthUrl, CHECK_TIMEOUT_MS);
    // Switched off under the check, which is why it failed.
    if (!phone.status().enabled) return { result: 'unused', memory: { ...emptyMemory(), counts } };
    if (!tailscaleWorks) {
        counts.offline += 1;
        return { result: 'offline', memory: { ...memory, counts } };
    }

    counts.failed += 1;
    phone.stepAside();
    const failingSince = memory.failingSince ?? startedAt;
    const failedChecks = memory.failedChecks + 1;
    const lasted = now() - failingSince >= GIVE_UP_AFTER_MS;
    if (lasted && failedChecks >= GIVE_UP_AFTER_CHECKS) {
        await phone.rollBack('unreachable');
        return { result: 'rolled back', memory: { ...emptyMemory(), counts } };
    }
    return { result: 'failed', memory: { failingSince, failedChecks, counts } };
}
