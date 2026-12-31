import { requireOptionalNativeModule } from 'expo';

export interface TunnelStatus {
    /** Null until this phone has joined the tailnet by itself. */
    nodeId: string | null;
    enabled: boolean;
    carriesTraffic: boolean;
    /** The separate Tailscale app is on, so there is another way to the clinic. */
    tailscaleApp: boolean;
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
