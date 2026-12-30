export type Bump = 'major' | 'minor' | 'patch' | 'other';

export interface VersionChange {
    name: string;
    from: string;
    to: string;
    bump: Bump;
    /** A major, or a minor of a 0.x package: semver lets those break things too (React Native does). */
    canBreak: boolean;
}

function withoutRange(version: string): string {
    return version.replace(/^[~^>=<\s]+/, '');
}

function numbers(version: string): number[] | null {
    const match = /^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?/.exec(version);
    if (!match) return null;
    return [Number(match[1]), Number(match[2] ?? 0), Number(match[3] ?? 0)];
}

export function bumpBetween(from: string, to: string): Bump {
    const before = numbers(from);
    const after = numbers(to);
    if (!before || !after) return 'other';
    if (before[0] !== after[0]) return 'major';
    if (before[1] !== after[1]) return 'minor';
    if (before[2] !== after[2]) return 'patch';
    return 'other';
}

export function versionChange(name: string, current: string, target: string): VersionChange {
    const from = withoutRange(current);
    const to = withoutRange(target);
    const bump = bumpBetween(from, to);
    const unstable = numbers(from)?.[0] === 0;
    return { name, from, to, bump, canBreak: bump === 'major' || (unstable && bump === 'minor') };
}

export function versionKey(changes: VersionChange[]): string {
    const parts = changes.map((change) => `${change.name}@${change.from}>${change.to}`);
    return parts.sort().join(' ');
}
