import type { Bump, Release } from '../../server/deploy/kinds.ts';

export const BUMP_LABELS: Record<Bump, { name: string; use: string }> = {
    patch: { name: 'Patch', use: 'Fixes and small changes.' },
    minor: { name: 'Minor', use: 'New features.' },
    major: { name: 'Major', use: 'A big change.' },
};

export function forceEffect({ apk, force }: Pick<Release, 'apk' | 'force'>): string {
    if (apk && force) return 'On: the app is locked on every phone until the new APK is installed.';
    if (apk) return 'Off: phones show a banner, and someone taps Install when they want.';
    if (force) return 'On: phones show a download screen and restart into it.';
    return 'Off: phones switch to it the next time the app is opened.';
}

export function releaseName(release: Release | null): string {
    if (!release) return 'Sent again';
    const name = release.bump === 'custom' ? 'Custom version' : BUMP_LABELS[release.bump].name;
    const carrier = release.apk ? 'APK' : 'update';
    return `${name}, ${carrier}${release.force ? ', forced' : ''}`;
}
