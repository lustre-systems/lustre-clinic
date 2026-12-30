export const BUMPS = ['patch', 'minor', 'major'] as const;

/** Which number goes up. It says nothing about how phones get the release. */
export type Bump = (typeof BUMPS)[number];

export interface Release {
    /** `custom` ships the version typed on the page. */
    bump: Bump | 'custom';
    /** Decided by the code, not picked: a native change cannot go out over the air. */
    apk: boolean;
    /** An update shows the download screen. An APK locks the app until it is installed. */
    force: boolean;
}

/** The commands in infra/RELEASING.md. Null sends the newest release again without building one. */
export function shipArgs(release: Release | null, version: string): string[] {
    if (!release) return ['deploy'];
    const args = [release.bump === 'custom' ? `--version=${version}` : `--${release.bump}`];
    if (release.apk) args.push('--apk');
    if (release.force) args.push('--force');
    return args;
}
