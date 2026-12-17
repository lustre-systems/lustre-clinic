import { type CopyVars, dateKey, keyParts, type LicenseStatus } from '@lustre/shared';
import { monthShort } from '../screens/day/time';

// Whole days after today that the license still covers: 0 on its last day.
export function daysAfterToday(daysLeft: number): number {
    return Math.max(0, daysLeft - 1);
}

export function shortDate(key: string): string {
    return `${keyParts(key).day} ${monthShort(key)}`;
}

export function longDate(key: string): string {
    return `${shortDate(key)} ${keyParts(key).year}`;
}

export function stampDate(iso: string, todayKey: string): string {
    const key = dateKey(iso);
    return key.slice(0, 4) === todayKey.slice(0, 4) ? shortDate(key) : longDate(key);
}

export function licenseLine(status: LicenseStatus, t: (copy: string, vars?: CopyVars) => string): string {
    if (!status.until) return t('Not activated yet');
    const date = longDate(status.until);
    return status.state === 'expired' ? t('Ended {date}', { date }) : t('Active until {date}', { date });
}
