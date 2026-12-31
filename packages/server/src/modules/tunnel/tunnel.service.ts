import { ERROR_CODE, GRANT_TTL_MINUTES, type TunnelReport } from '@lustre/shared';
import { asc, eq } from 'drizzle-orm';
import { config } from '../../config.ts';
import { db, type Executor } from '../../db/index.ts';
import { devices, roleGrants, tailnetRemovals } from '../../db/schema.ts';
import { AppError } from '../../errors/AppError.ts';
import { logger } from '../../logger.ts';
import { type JoinKey, type TailnetDevice, TailscaleApi } from './tailscale.ts';

const INVITATION_SECONDS = 5 * 60;
const REMOVE_AFTER_MS = 5_000;

interface Caller {
    deviceId: string | null;
}

interface TunnelState {
    /** False when this server cannot make keys, or the phone never got a role code. */
    invites: boolean;
    nodeId: string | null;
    enabled: boolean;
}

interface Invitation {
    key: string;
    hostname: string;
    controlUrl: string;
}

export interface PhoneTunnel {
    deviceId: string;
    label: string;
    role: string;
    enabled: boolean;
    joined: boolean;
    report: TunnelReport | null;
    reportedAt: Date | null;
}

let api: TailscaleApi | null | undefined;

function tailscale(): TailscaleApi | null {
    if (api !== undefined) return api;
    const clientId = config.TAILSCALE_OAUTH_CLIENT_ID;
    const clientSecret = config.TAILSCALE_OAUTH_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
        api = null;
        return api;
    }
    const phoneTag = config.TAILSCALE_PHONE_TAG;
    api = new TailscaleApi({ clientId, clientSecret, phoneTag, apiUrl: config.TAILSCALE_API_URL });
    return api;
}

/** For tests: a stand-in for Tailscale, or null for a server without credentials. */
export function useTailscale(next: TailscaleApi | null): void {
    api = next;
}

function unavailable(reason: string, cause?: unknown): AppError {
    return new AppError(ERROR_CODE.TUNNEL_UNAVAILABLE, reason, 422, { cause });
}

/**
 * The name a phone joins under. It ties a tailnet device to the role code it
 * came from, so a phone cannot claim another phone's device, or the server's,
 * and have it removed. The app works out the same name from the code it scans.
 */
function hostnameFor(codeHash: string): string {
    return `lustre-${codeHash.slice(0, 12)}`;
}

async function deviceWithHostname(caller: Caller) {
    if (!caller.deviceId) throw unavailable('this phone has no role code');
    const [row] = await db
        .select({ device: devices, codeHash: roleGrants.codeHash })
        .from(devices)
        .innerJoin(roleGrants, eq(roleGrants.id, devices.grantId))
        .where(eq(devices.id, caller.deviceId))
        .limit(1);
    if (!row) throw AppError.notFound('device');
    return { device: row.device, hostname: hostnameFor(row.codeHash) };
}

async function removeNow(client: TailscaleApi, nodeId: string): Promise<void> {
    try {
        await client.removeDevice(nodeId);
    } catch (err) {
        // Stays in the table, and the job asks again.
        logger.warn({ err, nodeId }, 'tailnet device not removed yet');
        return;
    }
    await db.delete(tailnetRemovals).where(eq(tailnetRemovals.nodeId, nodeId));
    logger.info({ nodeId }, 'tailnet device removed');
}

export const tunnelService = {
    async state(caller: Caller): Promise<TunnelState> {
        if (!caller.deviceId) return { invites: false, nodeId: null, enabled: false };
        const { device } = await deviceWithHostname(caller);
        return {
            invites: tailscale() !== null,
            nodeId: device.tailnetNodeId,
            enabled: device.tunnelEnabled,
        };
    },

    /** A key for a phone that already has its role, so nobody scans anything again. */
    async invite(caller: Caller): Promise<Invitation> {
        const client = tailscale();
        if (!client) throw unavailable('this server has no Tailscale credentials');
        const { device, hostname } = await deviceWithHostname(caller);

        let created: JoinKey;
        try {
            created = await client.createKey(INVITATION_SECONDS);
        } catch (err) {
            throw unavailable('Tailscale did not give a key', err);
        }
        logger.info({ deviceId: device.id, keyId: created.id }, 'tailnet invitation issued');
        return { key: created.key, hostname, controlUrl: config.TAILSCALE_CONTROL_URL };
    },

    /** A key to print in a role code. Null leaves the code as it was before the tunnel. */
    async keyForGrant(): Promise<JoinKey | null> {
        const client = tailscale();
        if (!client) return null;
        try {
            return await client.createKey(GRANT_TTL_MINUTES * 60);
        } catch (err) {
            // The code still works on a phone that is already on the tailnet.
            logger.warn({ err }, 'role code issued without a tailnet key');
            return null;
        }
    },

    /** Best effort: an unused key also dies by itself with the code. */
    async cancelKey(keyId: string | null): Promise<void> {
        const client = tailscale();
        if (!client || !keyId) return;
        try {
            await client.cancelKey(keyId);
        } catch (err) {
            logger.warn({ err, keyId }, 'tailnet key not cancelled');
        }
    },

    /** False when Tailscale is sure that is not this phone, so the phone joins afresh. */
    async joined(caller: Caller, nodeId: string, onlyWay: boolean): Promise<boolean> {
        const client = tailscale();
        if (!client) throw unavailable('this server has no Tailscale credentials');
        const { device, hostname } = await deviceWithHostname(caller);

        let found: TailnetDevice | null;
        try {
            found = await client.device(nodeId);
        } catch (err) {
            throw unavailable('Tailscale did not answer', err);
        }
        const isPhone = found?.tags.includes(config.TAILSCALE_PHONE_TAG) ?? false;
        if (!isPhone || found?.hostname !== hostname) {
            logger.warn({ deviceId: device.id, nodeId }, 'phone named a device that is not its own');
            return false;
        }

        await db.transaction(async (tx) => {
            const replaced = device.tailnetNodeId;
            if (replaced && replaced !== nodeId) await this.queueRemoval(tx, replaced);
            await tx
                .update(devices)
                .set({ tailnetNodeId: nodeId, tunnelEnabled: device.tunnelEnabled || onlyWay })
                .where(eq(devices.id, device.id));
        });
        logger.info({ deviceId: device.id, nodeId, onlyWay }, 'phone joined the tailnet');
        return true;
    },

    async report(caller: Caller, report: TunnelReport): Promise<void> {
        if (!caller.deviceId) return;
        await db
            .update(devices)
            .set({ tunnelReport: report, tunnelReportedAt: new Date() })
            .where(eq(devices.id, caller.deviceId));
    },

    /** Inside the transaction that takes the role away, so neither can happen without the other. */
    async queueRemoval(executor: Executor, nodeId: string): Promise<void> {
        await executor.insert(tailnetRemovals).values({ nodeId }).onConflictDoNothing();
    },

    /** A moment later, so the phone still hears from Lustre that its role was withdrawn. */
    removeSoon(): void {
        setTimeout(() => {
            this.removeQueued().catch((err) => logger.error({ err }, 'tailnet removal failed'));
        }, REMOVE_AFTER_MS);
    },

    async removeQueued(): Promise<void> {
        const client = tailscale();
        if (!client) return;
        const queued = await db.select().from(tailnetRemovals);
        for (const { nodeId } of queued) await removeNow(client, nodeId);
    },

    async phones(): Promise<PhoneTunnel[]> {
        const rows = await db.select().from(devices).orderBy(asc(devices.createdAt));
        return rows.map((row) => ({
            deviceId: row.id,
            label: row.label,
            role: row.role,
            enabled: row.tunnelEnabled,
            joined: row.tailnetNodeId !== null,
            report: row.tunnelReport,
            reportedAt: row.tunnelReportedAt,
        }));
    },

    async setEnabled(deviceId: string, enabled: boolean): Promise<void> {
        const changed = await db
            .update(devices)
            .set({ tunnelEnabled: enabled })
            .where(eq(devices.id, deviceId))
            .returning({ id: devices.id });
        if (changed.length === 0) throw AppError.notFound('device');
        logger.info({ deviceId, enabled }, 'tunnel switched');
    },

    /** On reaches only the phones that proved the tunnel works. Off reaches every phone. */
    async setAllEnabled(enabled: boolean): Promise<void> {
        const rows = await db.select().from(devices);
        for (const row of rows) {
            if (enabled && !row.tunnelReport?.works) continue;
            await this.setEnabled(row.id, enabled);
        }
    },
};
