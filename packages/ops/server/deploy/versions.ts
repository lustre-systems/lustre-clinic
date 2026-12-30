import { bumpVersion, formatVersion, parseVersion } from '../../../app/scripts/releaseVersion.ts';
import { run } from '../run.ts';
import { BUMPS, type Bump } from './kinds.ts';

const RELEASE_SCRIPT = 'packages/app/scripts/release.ts';
const TIMEOUT_MS = 60_000;

export interface DeployOption {
    bump: Bump;
    version: string | null;
    /** Why this version cannot ship now. */
    refusal: string | null;
}

export interface NextRelease {
    /** Phones need a new APK, because an update could not carry this code. */
    apk: boolean;
    options: DeployOption[];
}

interface NextPatch {
    version: string | null;
    refusal: string | null;
    needsApk: boolean;
}

export function parseNext(stdout: string, stderr: string): NextPatch {
    const last = stdout.trim().split('\n').at(-1) ?? '';
    if (parseVersion(last)) return { version: last, refusal: null, needsApk: false };
    const reason = stderr.replace(/^release: /, '').trim();
    const needsApk = reason.includes('something native changed') || reason.includes('no numbered APK');
    return { version: null, refusal: reason || 'Could not work out the next version.', needsApk };
}

// `next` only reads: it is what `bun ship` itself asks for the number.
async function readNextPatch(type: 'update' | 'apk'): Promise<NextPatch> {
    const command = ['bun', RELEASE_SCRIPT, 'next', type, '--patch'];
    const result = await run(command, { timeoutMs: TIMEOUT_MS });
    return parseNext(result.stdout, result.stderr);
}

/** Asking the script hashes the whole native project, so the other numbers are counted from the patch. */
export function optionsFrom({ version, refusal }: Pick<NextPatch, 'version' | 'refusal'>): DeployOption[] {
    const patch = version ? parseVersion(version) : null;
    return BUMPS.map((bump) => {
        if (!patch) return { bump, version: null, refusal };
        const next = bump === 'patch' ? patch : bumpVersion(patch, bump);
        return { bump, version: formatVersion(next), refusal: null };
    });
}

/** `bun ship` finds nothing to release under any other number once the changelog is cut for one. */
export function onlyCutVersion(option: DeployOption, cut: string | null): DeployOption {
    if (!cut || !option.version || option.version === cut) return option;
    return { ...option, version: null, refusal: `CHANGELOG.md is already cut for ${cut}. Ship that one.` };
}

export async function readNextRelease(): Promise<NextRelease> {
    const update = await readNextPatch('update');
    if (!update.needsApk) return { apk: false, options: optionsFrom(update) };
    const apk = await readNextPatch('apk');
    return { apk: true, options: optionsFrom(apk) };
}
