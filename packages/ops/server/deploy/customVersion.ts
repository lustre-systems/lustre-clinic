import { compareVersions, parseVersion } from '../../../app/scripts/releaseVersion.ts';

export interface CustomLimits {
    /** The next patch: anything lower is already released. Null when nothing can ship. */
    lowest: string | null;
    /** The version CHANGELOG.md is already cut for, which is then the only one that can ship. */
    cut: string | null;
}

/** Why a typed version cannot ship, or null when it can. Runs on the page and again on the server. */
export function customRefusal(typed: string, { lowest, cut }: CustomLimits): string | null {
    const isPlain = /^\d+\.\d+\.\d+$/.test(typed);
    const version = isPlain ? parseVersion(typed) : null;
    if (!version) return 'Type three numbers, like 1.20.0.';
    if (cut && typed !== cut) return `CHANGELOG.md is already cut for ${cut}. Ship that one.`;
    const minimum = lowest ? parseVersion(lowest) : null;
    if (!minimum) return 'Nothing can ship now.';
    if (compareVersions(version, minimum) < 0) return `It has to be ${lowest} or higher.`;
    return null;
}
