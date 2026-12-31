import type { ClinicOverview } from './ClinicCard.tsx';
import type { Tone } from './ui.tsx';

export type Phone = NonNullable<ClinicOverview['phones']>['phones'][number];

interface PhoneState {
    label: string;
    tone: Tone;
    note: string;
}

/** The last thing the phone said, in the order the operator needs to know it. */
export function phoneState({ joined, enabled, report }: Phone): PhoneState {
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
