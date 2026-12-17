import {
    type ClientRole,
    dateKey,
    ERROR_CODE,
    type ErrorCode,
    type LicenseStatus,
    type Role,
} from '@lustre/shared';

export type LicenseGate = 'none' | 'update' | 'lock' | 'waiting';

export type LicenseNotice =
    | { kind: 'ending'; daysLeft: number; until: string }
    | { kind: 'expired'; until: string };

// Lenient on leading zeros: the server passes MIN_APP_VERSION through as written.
const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;

function semver(text: string | null | undefined): [number, number, number] | null {
    const match = text?.trim().match(SEMVER);
    return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

export function needsAppUpdate(app: string | null | undefined, minApp: string | null | undefined): boolean {
    const have = semver(app);
    const need = semver(minApp);
    if (!have || !need) return false;
    for (let part = 0; part < 3; part += 1) {
        const a = have[part] ?? 0;
        const b = need[part] ?? 0;
        if (a !== b) return a < b;
    }
    return false;
}

export function extendsLicense(granted: Role | null, role: ClientRole): boolean {
    return (granted ?? role) !== 'secretary';
}

export function licenseGate(input: {
    status: LicenseStatus | null | undefined;
    app: string | null | undefined;
    minApp: string | null | undefined;
    extendsLicense: boolean;
}): LicenseGate {
    if (needsAppUpdate(input.app, input.minApp)) return 'update';
    const status = input.status;
    if (!status?.enforced || status.state !== 'missing') return 'none';
    return input.extendsLicense ? 'lock' : 'waiting';
}

export function licenseNotice(status: LicenseStatus | null | undefined): LicenseNotice | null {
    if (!status?.enforced || !status.until) return null;
    if (status.state === 'ending' && status.daysLeft !== null) {
        return { kind: 'ending', daysLeft: status.daysLeft, until: status.until };
    }
    if (status.state === 'expired') return { kind: 'expired', until: status.until };
    return null;
}

export function writesPaused(status: LicenseStatus | null | undefined): boolean {
    return status?.enforced === true && status.state === 'expired';
}

// Share of the current term used up, from when it was last applied to `until`.
export function termUsed(status: LicenseStatus, todayKey: string): number {
    const at = status.history[0]?.at;
    const from = at ? dateKey(at) : null;
    if (!from || !status.until) return 0;
    const span = dayNumber(status.until) - dayNumber(from) + 1;
    const used = dayNumber(todayKey) - dayNumber(from);
    if (span <= 0) return 1;
    return Math.min(1, Math.max(0, used / span));
}

function dayNumber(key: string): number {
    return Math.floor(Date.parse(`${key}T00:00:00Z`) / 86_400_000);
}

export const APPLY_REFUSED: Partial<Record<ErrorCode, string>> = {
    [ERROR_CODE.LICENSE_WRONG_CLINIC]:
        'This key belongs to another clinic. Check you opened the message meant for {clinic}.',
    [ERROR_CODE.LICENSE_ALREADY_EXPIRED]: 'This key has already ended. Ask Lustre for a new one.',
    [ERROR_CODE.LICENSE_MALFORMED]: 'That is not a whole license key. Check it against the message.',
    [ERROR_CODE.LICENSE_OLDER_THAN_CURRENT]:
        'This key ends before the license you already have. Use the newest one we sent.',
    [ERROR_CODE.ROLE_FORBIDDEN]: 'Only the doctor’s or the admin’s phone can activate the license.',
};
