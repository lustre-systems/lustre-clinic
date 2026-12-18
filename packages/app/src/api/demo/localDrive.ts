import { sealEnvelope, todayKey } from '@lustre/shared';
import Constants from 'expo-constants';
import {
    backupsPastKept,
    type DriveBackup,
    DriveError,
    type DriveFetch,
    deleteBackup,
    downloadBackup,
    driveAccount,
    listBackups,
    uploadBackup,
} from './drive';
import { noteDriveLink } from './exported';
import {
    clearDriveDirtyIf,
    clinicEpoch,
    driveDirtyStamp,
    noteDriveDirty,
    type PickedClinic,
    pickedFromSnapshot,
    readDriveMeta,
    storeHasRecords,
    storeSnapshot,
    writeDriveBackupAt,
} from './local';
import { randomIv, readVault } from './vault';

const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const REVOKE_ENDPOINT = 'https://oauth2.googleapis.com/revoke';
const LINK_KEY = 'lustre.drive.link';
const DAY_MS = 24 * 3_600_000;

interface DriveLink {
    refreshToken: string;
    account: string | null;
    signedOutAt: string | null;
}

function secureStore(): typeof import('expo-secure-store') {
    return require('expo-secure-store') as typeof import('expo-secure-store');
}

function fetcher(): DriveFetch {
    const { fetch } = require('expo/fetch') as { fetch: unknown };
    return fetch as DriveFetch;
}

export function driveClientId(): string | null {
    const id = (Constants.expoConfig?.extra as { driveClientId?: unknown } | undefined)?.driveClientId;
    return typeof id === 'string' && id ? id : null;
}

function readLink(): DriveLink | null {
    try {
        const raw = secureStore().getItem(LINK_KEY);
        return raw ? (JSON.parse(raw) as DriveLink) : null;
    } catch {
        return null;
    }
}

async function writeLink(link: DriveLink | null): Promise<void> {
    if (link) await secureStore().setItemAsync(LINK_KEY, JSON.stringify(link));
    else await secureStore().deleteItemAsync(LINK_KEY);
    announce(link);
}

function announce(link: DriveLink | null): void {
    noteDriveLink(
        link
            ? { account: link.account, signedOutAt: link.signedOutAt ? new Date(link.signedOutAt) : null }
            : null,
    );
}

export function hydrateDriveLink(): void {
    announce(readLink());
}

let access: { token: string; until: number; client: string } | null = null;

async function accessToken(): Promise<string> {
    const client = driveClientId();
    const link = readLink();
    if (!client || !link) throw new DriveError('signedOut', 'not linked');
    if (access && access.client === client && access.until > Date.now()) return access.token;

    const response = await fetcher()(TOKEN_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            client_id: client,
            grant_type: 'refresh_token',
            refresh_token: link.refreshToken,
        }).toString(),
    });
    const body = (await response.json().catch(() => ({}))) as {
        access_token?: string;
        expires_in?: number;
        error?: string;
    };
    if (body.error === 'invalid_grant') {
        await writeLink({ ...link, signedOutAt: new Date().toISOString() });
        throw new DriveError('signedOut', 'the grant was revoked');
    }
    if (!response.ok || !body.access_token) throw new DriveError('failed', `token: ${response.status}`);
    access = {
        token: body.access_token,
        client,
        until: Date.now() + ((body.expires_in ?? 3600) - 60) * 1000,
    };
    return access.token;
}

export async function linkDrive(refreshToken: string, token: string): Promise<void> {
    const account = await driveAccount(fetcher(), token).catch(() => null);
    access = null;
    await writeLink({ refreshToken, account, signedOutAt: null });
}

let running: Promise<Date> | null = null;

function upload(): Promise<Date> {
    running ??= uploadNow().finally(() => {
        running = null;
    });
    return running;
}

async function uploadNow(): Promise<Date> {
    const at = new Date();
    const epoch = clinicEpoch();
    const stamp = driveDirtyStamp();
    const snapshot = sealedSnapshot(at);
    try {
        const send = fetcher();
        const token = await accessToken();
        const id = await uploadBackup(
            send,
            token,
            `lustre-clinic-${todayKey(at.getTime())}.db.enc`,
            snapshot,
        );
        if (clinicEpoch() !== epoch) {
            // The phone opened another clinic while this one uploaded; the file must not pass for its backup.
            if (id) await deleteBackup(send, token, id).catch(() => undefined);
            throw new DriveError('failed', 'the clinic was replaced during the upload');
        }
        writeDriveBackupAt(at);
        clearDriveDirtyIf(stamp);
        try {
            const past = backupsPastKept(await listBackups(send, token));
            for (const old of past) await deleteBackup(send, token, old.id);
        } catch {}
        return at;
    } catch (error) {
        if (clinicEpoch() === epoch) noteDriveDirty();
        if (error instanceof DriveError && error.kind === 'signedOut') {
            const link = readLink();
            if (link && !link.signedOutAt) await writeLink({ ...link, signedOutAt: at.toISOString() });
        }
        throw error;
    }
}

export function backUpToDrive(): Promise<Date> {
    return upload();
}

function isBackupDue(lastAt: Date | null, dirty: boolean, now: number = Date.now()): boolean {
    if (!lastAt) return true;
    return dirty && now - lastAt.getTime() >= DAY_MS;
}

export async function backUpIfDue(): Promise<boolean> {
    const link = readLink();
    if (!driveClientId() || !link || link.signedOutAt) return false;
    if (!storeHasRecords()) return false;
    const { lastBackupAt, dirty } = readDriveMeta();
    if (!isBackupDue(lastBackupAt, dirty)) return false;
    await upload();
    return true;
}

export async function listDriveBackups(): Promise<DriveBackup[]> {
    return listBackups(fetcher(), await accessToken());
}

// Every backup leaves the phone sealed with the clinic's backup key; only the recovery code opens it.
function sealedSnapshot(at: Date): Uint8Array {
    const snapshot = storeSnapshot(at);
    const vault = readVault();
    if (!vault) throw new DriveError('failed', 'the clinic has no recovery code');
    return sealEnvelope(snapshot, vault.keys.backup, randomIv());
}

/** `code` is the recovery code the doctor typed, for a backup this phone's own code does not open. */
export async function fetchDriveBackup(id: string, code?: string): Promise<PickedClinic> {
    return pickedFromSnapshot(await downloadBackup(fetcher(), await accessToken(), id), code);
}

export async function deleteDriveBackups(): Promise<void> {
    const send = fetcher();
    const token = await accessToken();
    for (const backup of await listBackups(send, token)) await deleteBackup(send, token, backup.id);
}

export async function unlinkDrive(): Promise<void> {
    const link = readLink();
    access = null;
    await writeLink(null);
    if (!link) return;
    await fetcher()(REVOKE_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token: link.refreshToken }).toString(),
    }).catch(() => undefined);
}
