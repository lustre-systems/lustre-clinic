import { TRPC_ENDPOINT } from '@lustre/shared';
import { useQuery } from '@tanstack/react-query';
// biome-ignore lint/style/noRestrictedImports: keeps the native tunnel in step with the server on a timer and `AppState`, all outside React
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { stopListening } from '../../modules/lustre-listener';
import { tunnel } from '../../modules/lustre-tunnel';
import {
    serverAddresses,
    serverNow,
    trpcClient,
    useConnection,
    useCredential,
    useDeviceBackend,
    useTRPC,
} from '../api';
import { clinicIsOpen, REST_AFTER_MS } from './rest';
import { createTunnelSync } from './sync';

// How soon a phone in use follows the operator's switch.
const SYNC_EVERY_MS = 60_000;

const sync = tunnel
    ? createTunnelSync(tunnel, {
          state: () => trpcClient.tunnel.state.query(),
          invite: () => trpcClient.tunnel.invite.mutate(),
          joined: (input) => trpcClient.tunnel.joined.mutate(input),
          report: (report) => trpcClient.tunnel.report.mutate(report),
          rolledBack: (reason) => trpcClient.tunnel.rolledBack.mutate({ reason }),
      })
    : null;

let syncing = false;

async function syncOnce(): Promise<void> {
    const { tailscale } = serverAddresses();
    if (!sync || !tailscale || syncing) return;
    syncing = true;
    try {
        await sync(`${tailscale}${TRPC_ENDPOINT}/health.check`);
    } catch {
        // The server or Tailscale did not answer. The next round tries again.
    } finally {
        syncing = false;
    }
}

export function useTunnelSync(): void {
    const { credential } = useCredential();
    const onServer = useDeviceBackend().backend === null;
    // Part of the condition so that connecting is what starts a round, not the next minute.
    const online = useConnection().status === 'online';
    const active = tunnel !== null && onServer && online && credential !== null;

    useEffect(() => {
        if (!active) return;
        void syncOnce();
        const timer = setInterval(() => {
            if (AppState.currentState === 'active') void syncOnce();
        }, SYNC_EVERY_MS);
        const subscription = AppState.addEventListener('change', (state) => {
            if (state === 'active') void syncOnce();
        });
        return () => {
            clearInterval(timer);
            subscription.remove();
        };
    }, [active]);
}

/** Lets go of the tunnel, and of the notice that keeps the app awake for it, once the clinic is closed. */
export function useTunnelRest(): void {
    const trpc = useTRPC();
    const schedule = useQuery(trpc.settings.schedule.queryOptions(undefined, { enabled: tunnel !== null }));
    const days = useRef(schedule.data);
    days.current = schedule.data;

    useEffect(() => {
        if (!tunnel) return;
        const native = tunnel;
        let timer: ReturnType<typeof setInterval> | null = null;

        function stopWaiting() {
            if (timer) clearInterval(timer);
            timer = null;
        }

        function restIfClosed() {
            if (!native.status().enabled) return;
            const now = new Date(serverNow());
            if (clinicIsOpen(days.current ?? [], now)) return;
            stopWaiting();
            stopListening();
            void native.rest();
        }

        const subscription = AppState.addEventListener('change', (state) => {
            if (state === 'active') {
                stopWaiting();
                void native.wake();
            } else if (state === 'background' && timer === null) {
                timer = setInterval(restIfClosed, REST_AFTER_MS);
            }
        });
        return () => {
            stopWaiting();
            subscription.remove();
        };
    }, []);
}
