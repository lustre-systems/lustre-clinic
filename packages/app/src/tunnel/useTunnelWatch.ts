import { TRPC_ENDPOINT } from '@lustre/shared';
import AsyncStorage from '@react-native-async-storage/async-storage';
// biome-ignore lint/style/noRestrictedImports: checks the native tunnel on a timer and `AppState`, all outside React
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { tunnel } from '../../modules/lustre-tunnel';
import {
    getConnectionState,
    reprobe,
    serverAddresses,
    trpcClient,
    useConnection,
    useCredential,
    useDeviceBackend,
} from '../api';
import { checkTunnel, emptyCounts, emptyMemory, hasCounts, type WatchMemory } from './watch';

const MEMORY_KEY = 'lustre.tunnel.watch';
const CHECK_EVERY_MS = 60_000;
const SEND_EVERY_MS = 10 * 60_000;

let sentAt = 0;
let watching = false;

async function readMemory(): Promise<WatchMemory> {
    const stored = await AsyncStorage.getItem(MEMORY_KEY);
    return stored ? (JSON.parse(stored) as WatchMemory) : emptyMemory();
}

async function writeMemory(memory: WatchMemory): Promise<void> {
    await AsyncStorage.setItem(MEMORY_KEY, JSON.stringify(memory));
}

async function sendCounts(memory: WatchMemory): Promise<void> {
    await trpcClient.tunnel.count.mutate(memory.counts);
    sentAt = Date.now();
    await writeMemory({ ...memory, counts: emptyCounts() });
}

async function watch(): Promise<void> {
    const { tailscale } = serverAddresses();
    if (!tunnel || !tailscale) return;

    const before = await readMemory();
    const { result, memory } = await checkTunnel(tunnel, before, `${tailscale}${TRPC_ENDPOINT}/health.check`);
    await writeMemory(memory);

    const wentAround = result === 'failed' || result === 'rolled back';
    const isOnline = getConnectionState().status === 'online';
    // Offline only because the tunnel failed: the Tailscale app goes first now.
    if (wentAround && !isOnline) await reprobe();

    const isDue = wentAround || Date.now() - sentAt >= SEND_EVERY_MS;
    if (isDue && hasCounts(memory.counts)) await sendCounts(memory);
}

async function watchOnce(): Promise<void> {
    if (watching || AppState.currentState !== 'active') return;
    watching = true;
    try {
        await watch();
    } catch {
        // The counts did not get through. They are kept for the next round.
    } finally {
        watching = false;
    }
}

/** Runs offline too: a tunnel that swallows everything is what makes the app look offline. */
export function useTunnelWatch(): void {
    const { credential } = useCredential();
    const onServer = useDeviceBackend().backend === null;
    const isOffline = useConnection().status === 'offline';
    const active = tunnel !== null && onServer && credential !== null;

    useEffect(() => {
        if (!active) return;
        void watchOnce();
        const timer = setInterval(() => void watchOnce(), CHECK_EVERY_MS);
        const subscription = AppState.addEventListener('change', () => void watchOnce());
        return () => {
            clearInterval(timer);
            subscription.remove();
        };
    }, [active]);

    useEffect(() => {
        if (active && isOffline) void watchOnce();
    }, [active, isOffline]);
}
