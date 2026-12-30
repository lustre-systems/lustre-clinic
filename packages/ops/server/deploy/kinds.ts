export const DEPLOY_KINDS = ['patch', 'screen', 'minor', 'apk', 'major'] as const;

export type DeployKind = (typeof DEPLOY_KINDS)[number];

/** `retry` sends the newest release again without building a new one. */
export type DeployAction = DeployKind | 'retry';

// The commands in infra/RELEASING.md.
export const SHIP_ARGS: Record<DeployAction, string[]> = {
    patch: [],
    screen: ['--screen'],
    minor: ['--minor'],
    apk: ['--apk'],
    major: ['--apk', '--major'],
    retry: ['deploy'],
};

export const NEEDS_APK: Record<DeployKind, boolean> = {
    patch: false,
    screen: false,
    minor: false,
    apk: true,
    major: true,
};
