import type { Invitation } from '@lustre/shared';
import { CryptoDigestAlgorithm, digestStringAsync } from 'expo-crypto';
import { tunnel } from '../../modules/lustre-tunnel';
import { reprobe } from '../api';

export const NOT_LET_IN =
    'This code could not connect the phone to the clinic. It may have been used or expired. Ask for a new one.';

export class TailnetRefusedError extends Error {
    constructor() {
        super(NOT_LET_IN);
        this.name = 'TailnetRefusedError';
    }
}

/** The server works out the same name from the code, and knows the phone by it. */
async function hostnameFor(code: string): Promise<string> {
    const digest = await digestStringAsync(CryptoDigestAlgorithm.SHA256, code);
    return `lustre-${digest.slice(0, 12)}`;
}

/** Gets a phone that cannot reach the clinic onto its tailnet, with the key in the role code. */
export async function enterTailnet({ code, tailnetKey, controlUrl }: Invitation): Promise<void> {
    if (!tunnel || !tailnetKey) return;
    // Already in, through the Tailscale app or an earlier code. The key is left unused.
    if (await reprobe()) return;

    const hostname = await hostnameFor(code);
    try {
        await tunnel.join({ key: tailnetKey, hostname, controlUrl: controlUrl ?? '' });
    } catch {
        throw new TailnetRefusedError();
    }
    await tunnel.setEnabled(true);
}

/** The device stays listed on the tailnet, without its keys, until an admin withdraws its role. */
export async function leaveTailnet(): Promise<void> {
    await tunnel?.setEnabled(false);
    await tunnel?.leave();
}
