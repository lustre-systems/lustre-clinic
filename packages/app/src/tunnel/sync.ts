import type { TunnelReport, TunnelRollback } from '@lustre/shared';
import type { TunnelInvitation, TunnelStatus } from '../../modules/lustre-tunnel';

const CHECK_TIMEOUT_MS = 5_000;
// Each try starts the tunnel, so a phone that cannot use it must not try all day.
const RETRY_MS = 10 * 60_000;
const REPORT_EVERY_MS = 60 * 60_000;

/** The native side, as much of it as this needs. */
export interface PhoneTunnel {
    status(): TunnelStatus;
    join(invitation: TunnelInvitation): Promise<string>;
    reaches(url: string, timeoutMs: number): Promise<boolean>;
    setEnabled(on: boolean): Promise<void>;
    rollbackHeard(): void;
}

export interface TunnelServer {
    state(): Promise<{ invites: boolean; nodeId: string | null; enabled: boolean }>;
    invite(): Promise<TunnelInvitation>;
    /** False when that is certainly not this phone's device, or it is gone. */
    joined(input: { nodeId: string; onlyWay: boolean }): Promise<boolean>;
    report(report: TunnelReport): Promise<void>;
    /** Switches this phone off on the server too. */
    rolledBack(reason: TunnelRollback): Promise<void>;
}

/**
 * Keeps this phone and the server agreed on the tunnel: joins the tailnet once,
 * follows the operator's switch, and says whether it works. The switch only
 * decides what the phone uses, so "works" is known before it is turned on.
 */
export function createTunnelSync(phone: PhoneTunnel, server: TunnelServer, now: () => number = Date.now) {
    let joinFailedAt: number | null = null;
    let check: { works: boolean; at: number } | null = null;
    let reported: { text: string; at: number } | null = null;

    function recent(at: number | undefined | null, withinMs: number): boolean {
        return at !== undefined && at !== null && now() - at < withinMs;
    }

    async function claim(nodeId: string): Promise<boolean> {
        const onlyWay = !phone.status().tailscaleApp;
        // The server can only hear about it through the tunnel then.
        if (onlyWay) await phone.setEnabled(true);
        return server.joined({ nodeId, onlyWay });
    }

    async function join(): Promise<boolean> {
        if (recent(joinFailedAt, RETRY_MS)) return false;
        joinFailedAt = now();
        const invitation = await server.invite();
        const nodeId = await phone.join(invitation);
        joinFailedAt = null;
        check = null;
        return claim(nodeId);
    }

    /** True once the server knows this phone's own place on the tailnet. */
    async function settleNode(known: string | null): Promise<boolean> {
        const { nodeId } = phone.status();
        if (nodeId !== null && nodeId === known) return true;
        // Joined from a role code, or the answer to `joined` was lost. A failed
        // call throws and is tried later: joining again gives up the old place.
        if (nodeId !== null && (await claim(nodeId))) return true;
        return join();
    }

    async function checkIfDue(healthUrl: string): Promise<void> {
        if (check?.works || recent(check?.at, RETRY_MS)) return;
        const works = await phone.reaches(healthUrl, CHECK_TIMEOUT_MS);
        check = { works, at: now() };
    }

    async function follow(enabled: boolean): Promise<void> {
        if (phone.status().enabled !== enabled) await phone.setEnabled(enabled);
    }

    async function report(): Promise<void> {
        const { enabled, carriesTraffic, tailscaleApp } = phone.status();
        // A tunnel that just stumbled is still the only way in without the Tailscale app.
        const usesTunnel = carriesTraffic || (enabled && !tailscaleApp);
        const current: TunnelReport = {
            works: carriesTraffic || check?.works === true,
            route: usesTunnel ? 'tunnel' : 'app',
            tailscaleApp,
        };
        const text = JSON.stringify(current);
        if (reported?.text === text && recent(reported.at, REPORT_EVERY_MS)) return;
        await server.report(current);
        reported = { text, at: now() };
    }

    /** Before anything else, or the server's switch would turn the tunnel straight back on. */
    async function tellRollback(): Promise<void> {
        const { rolledBack } = phone.status();
        if (!rolledBack) return;
        await server.rolledBack(rolledBack);
        phone.rollbackHeard();
        check = null;
    }

    /** Throws when the server does not answer; the next call picks up where this one stopped. */
    return async function sync(healthUrl: string): Promise<void> {
        await tellRollback();
        const before = await server.state();
        if (!before.invites) {
            // No credentials on the server: a phone that joined earlier still follows the switch.
            if (before.nodeId !== null) await follow(before.enabled);
            return;
        }
        const settled = await settleNode(before.nodeId);
        if (!settled) return;

        const { enabled } = await server.state();
        await follow(enabled);
        await checkIfDue(healthUrl);
        await report();
    };
}
