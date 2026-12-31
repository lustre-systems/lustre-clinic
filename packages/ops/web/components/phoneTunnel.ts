import type { ClinicOverview } from './ClinicCard.tsx';
import type { Tone } from './ui.tsx';

export type Phone = NonNullable<ClinicOverview['phones']>['phones'][number];

interface PhoneState {
    label: string;
    tone: Tone;
    note: string;
}

const ROLLBACK_NOTES = {
    unreachable: 'The tunnel stopped answering while Tailscale worked, so the phone switched it off.',
    crashed: 'The app kept crashing with the tunnel on, so the phone switched it off.',
};

/** The last thing the phone said, in the order the operator needs to know it. */
export function phoneState({ joined, enabled, report, rollback }: Phone): PhoneState {
    if (rollback) return { label: 'Rolled back', tone: 'danger', note: ROLLBACK_NOTES[rollback.reason] };
    if (!report || !joined) {
        const note = joined
            ? 'Joined, but it has not reported yet.'
            : 'Needs the app version with the tunnel, opened once.';
        return { label: 'Not ready', tone: 'neutral', note };
    }
    if (!report.works) {
        return {
            label: 'Tunnel failed',
            tone: 'danger',
            note: 'The server did not answer through the tunnel.',
        };
    }
    if (enabled && report.route === 'app') {
        return {
            label: 'On, not used',
            tone: 'due',
            note: 'Switched on, but still going through Tailscale.',
        };
    }
    if (!enabled)
        return { label: 'Ready', tone: 'success', note: 'Tested. Using the Tailscale app for now.' };
    const note = report.tailscaleApp
        ? 'Tailscale app is on as a fallback.'
        : 'No Tailscale app: its only way in.';
    return { label: 'Using the tunnel', tone: 'success', note };
}

/** Off would cut this phone off, and it could not hear about being switched on again. */
export function isOnlyWayIn({ enabled, report }: Phone): boolean {
    return enabled && report?.tailscaleApp === false;
}

type Day = Phone['days'][number];

// Weak signal alone can fail one check in a hundred.
const MAX_FAILED_SHARE = 0.01;
const MIN_CHECKS = 10;

function checksOf(day: Day): number {
    return day.worked + day.failed;
}

function isClean(day: Day): boolean {
    return day.rollbacks === 0 && day.failed <= checksOf(day) * MAX_FAILED_SHARE;
}

/** Days in a row, up to the newest, on which the phone did not need the Tailscale app. */
export function cleanDays({ days }: Phone): number {
    let clean = 0;
    for (const day of days) {
        // A phone hardly opened that day proves nothing, but its failures still count.
        if (isClean(day) && checksOf(day) < MIN_CHECKS) continue;
        if (!isClean(day)) break;
        clean += 1;
    }
    return clean;
}

/** One line for the last two weeks. Null for a phone that never used the tunnel. */
export function historyNote(phone: Phone): string | null {
    let worked = 0;
    let failed = 0;
    let offline = 0;
    let slowestMs = 0;
    for (const day of phone.days) {
        worked += day.worked;
        failed += day.failed;
        offline += day.offline;
        slowestMs = Math.max(slowestMs, day.slowestMs);
    }
    if (worked + failed + offline === 0) return null;

    const checks = `${worked} of ${worked + failed} checks worked`;
    const slowest = `slowest ${(slowestMs / 1000).toFixed(1)} s`;
    const clean = `Clean days in a row: ${cleanDays(phone)}`;
    return `${clean} · ${checks} · ${slowest} · without internet: ${offline}`;
}
