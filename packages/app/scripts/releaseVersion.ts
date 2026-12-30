export interface Version {
    major: number;
    minor: number;
    patch: number;
}

const SEMVER = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function parseVersion(text: string): Version | null {
    const match = text.trim().match(SEMVER);
    if (!match) return null;
    return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]) };
}

export function formatVersion({ major, minor, patch }: Version): string {
    return `${major}.${minor}.${patch}`;
}

export function compareVersions(a: Version, b: Version): number {
    return a.major - b.major || a.minor - b.minor || a.patch - b.patch;
}

function highest(texts: readonly (string | null | undefined)[]): Version | null {
    let best: Version | null = null;
    for (const text of texts) {
        const version = text ? parseVersion(text) : null;
        if (version && (!best || compareVersions(version, best) > 0)) best = version;
    }
    return best;
}

export const FIRST_VERSION: Version = { major: 1, minor: 0, patch: 0 };

export type Bump = 'patch' | 'minor' | 'major';

export function bumpVersion({ major, minor, patch }: Version, bump: Bump): Version {
    if (bump === 'major') return { major: major + 1, minor: 0, patch: 0 };
    if (bump === 'minor') return { major, minor: minor + 1, patch: 0 };
    return { major, minor, patch: patch + 1 };
}

/** APKs and updates share one line of numbers. */
export function nextVersion(released: readonly (string | null | undefined)[], bump: Bump): Version {
    const last = highest(released);
    return last ? bumpVersion(last, bump) : FIRST_VERSION;
}

export function isAboveAll(version: Version, released: readonly (string | null | undefined)[]): boolean {
    const last = highest(released);
    return !last || compareVersions(version, last) > 0;
}

export function tagFor(version: Version): string {
    return `v${formatVersion(version)}`;
}
