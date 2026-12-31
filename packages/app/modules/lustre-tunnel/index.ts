import type { TunnelRollback } from '@lustre/shared';
import { requireOptionalNativeModule } from 'expo';

export interface TunnelStatus {
    /** Null until this phone has joined the tailnet by itself. */
    nodeId: string | null;
    enabled: boolean;
    carriesTraffic: boolean;
    /** The separate Tailscale app is on, so there is another way to the clinic. */
    tailscaleApp: boolean;
    /** Why this phone switched the tunnel off by itself, until the server has heard. */
    rolledBack: TunnelRollback | null;
}

export interface TunnelInvitation {
    key: string;
    hostname: string;
    /** Empty for Tailscale's own. */
    controlUrl: string;
}

interface LustreTunnelNative {
    status(): TunnelStatus;
    join(invitation: TunnelInvitation): Promise<string>;
    reaches(url: string, timeoutMs: number): Promise<boolean>;
    /** Whether the server answers through the Tailscale app. */
    reachesDirectly(url: string, timeoutMs: number): Promise<boolean>;
    /** Lets the Tailscale app go first for the next minute. */
    stepAside(): void;
    /** Requests the Tailscale app had to take over, since the last call. */
    takeFallbacks(): number;
    rollBack(reason: TunnelRollback): Promise<void>;
    rollbackHeard(): void;
    setEnabled(on: boolean): Promise<void>;
    leave(): Promise<void>;
    rest(): Promise<void>;
    wake(): Promise<void>;
}

/** Null on iOS and in an APK from before the tunnel. */
export const tunnel = requireOptionalNativeModule<LustreTunnelNative>('LustreTunnel');

/** Switched on, with no Tailscale app beside it to fall back to. */
export function tunnelIsOnlyWay(): boolean {
    const status = tunnel?.status();
    return status?.enabled === true && !status.tailscaleApp;
}
