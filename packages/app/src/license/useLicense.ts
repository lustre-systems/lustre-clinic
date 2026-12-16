import type { LicenseStatus } from '@lustre/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Constants from 'expo-constants';
// biome-ignore lint/style/noRestrictedImports: listens for license refusals from the API layer, mirrors the paused state into the ui write gate, and refetches the query cache when the lock lifts
import { useEffect, useRef } from 'react';
import { onLicenseRefusal, useDeviceBackend, useTRPC } from '../api';
import { setWritesPaused } from '../components/ui';
import { useRole } from '../shell/useRole';
import {
    extendsLicense,
    type LicenseGate,
    type LicenseNotice,
    licenseGate,
    licenseNotice,
    writesPaused,
} from './license';

export const WAITING_CHECK_MS = 10_000;
const QUIET_CHECK_MS = 15 * 60_000;

const APP_VERSION = Constants.expoConfig?.version ?? null;

function checkEvery(status: LicenseStatus | undefined): number {
    return status?.enforced && status.state === 'missing' ? WAITING_CHECK_MS : QUIET_CHECK_MS;
}

export function useLicenseStatus() {
    const trpc = useTRPC();
    const local = useDeviceBackend().backend === 'local';
    return useQuery(
        trpc.license.status.queryOptions(undefined, {
            enabled: !local,
            refetchInterval: (query) => checkEvery(query.state.data),
        }),
    );
}

function useMinApp(): string | null {
    const trpc = useTRPC();
    const local = useDeviceBackend().backend === 'local';
    const version = useQuery(
        trpc.version.queryOptions(undefined, { enabled: !local, refetchInterval: 60 * 60_000 }),
    );
    return version.data?.minApp ?? null;
}

export function useExtendsLicense(): boolean {
    const { role, granted } = useRole();
    return extendsLicense(granted, role);
}

export interface LicenseView {
    status: LicenseStatus | null;
    app: string | null;
    minApp: string | null;
    gate: LicenseGate;
    notice: LicenseNotice | null;
    extends: boolean;
}

export function useLicense(): LicenseView {
    const status = useLicenseStatus().data ?? null;
    const minApp = useMinApp();
    const canExtend = useExtendsLicense();
    return {
        status,
        app: APP_VERSION,
        minApp,
        gate: licenseGate({ status, app: APP_VERSION, minApp, extendsLicense: canExtend }),
        notice: licenseNotice(status),
        extends: canExtend,
    };
}

// Mounted once, by the shell: keeps the status fresh after a refusal and greys the write buttons.
export function useLicenseShell(onPaused: (reason: string) => void): LicenseView {
    const view = useLicense();
    const trpc = useTRPC();
    const client = useQueryClient();
    const paused = writesPaused(view.status);

    useEffect(() => setWritesPaused(paused, onPaused), [paused, onPaused]);

    // Reads refused while locked sit in an error state; refetch them all once the lock lifts.
    const locked = view.gate !== 'none';
    const wasLocked = useRef(locked);
    useEffect(() => {
        if (wasLocked.current && !locked) void client.invalidateQueries();
        wasLocked.current = locked;
    }, [locked, client]);

    useEffect(
        () =>
            onLicenseRefusal(() => {
                void client.invalidateQueries(trpc.license.status.pathFilter());
            }),
        [client, trpc],
    );

    return view;
}

export function useApplyLicense() {
    const trpc = useTRPC();
    const client = useQueryClient();
    return useMutation(
        trpc.license.applyCode.mutationOptions({
            onSuccess: (next) => {
                client.setQueryData(trpc.license.status.queryKey(), next);
                void client.invalidateQueries();
            },
        }),
    );
}
