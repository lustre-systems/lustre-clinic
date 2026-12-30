import { run } from '../run.ts';
import { type DeployKind, NEEDS_APK } from './kinds.ts';

const RELEASE_SCRIPT = 'packages/app/scripts/release.ts';
const TIMEOUT_MS = 60_000;

const NEXT_FLAGS: Record<DeployKind, string[]> = {
    patch: [],
    screen: [],
    minor: ['--minor'],
    apk: [],
    major: ['--major'],
};

export interface DeployOption {
    kind: DeployKind;
    version: string | null;
    /** Why this kind cannot ship now. */
    refusal: string | null;
}

export function parseNext(kind: DeployKind, stdout: string, stderr: string): DeployOption {
    const last = stdout.trim().split('\n').at(-1) ?? '';
    if (/^\d+\.\d+\.\d+$/.test(last)) return { kind, version: last, refusal: null };
    if (stderr.includes('something native changed')) {
        return { kind, version: null, refusal: 'Something native changed, so phones need a new APK.' };
    }
    const reason = stderr.replace(/^release: /, '').trim();
    return { kind, version: null, refusal: reason || 'Could not work out the next version.' };
}

// `next` only reads: it is what `bun ship` itself asks for the number.
async function readOption(kind: DeployKind): Promise<DeployOption> {
    const type = NEEDS_APK[kind] ? 'apk' : 'update';
    const command = ['bun', RELEASE_SCRIPT, 'next', type, ...NEXT_FLAGS[kind]];
    const result = await run(command, { timeoutMs: TIMEOUT_MS });
    return parseNext(kind, result.stdout, result.stderr);
}

// Working out an update's number hashes the whole native project, so it is not asked for twice.
async function readUpdateOptions(): Promise<DeployOption[]> {
    const patch = await readOption('patch');
    const screen: DeployOption = { ...patch, kind: 'screen' };
    const minor: DeployOption = patch.refusal ? { ...patch, kind: 'minor' } : await readOption('minor');
    return [patch, screen, minor];
}

export async function readOptions(): Promise<DeployOption[]> {
    const [updates, apk, major] = await Promise.all([
        readUpdateOptions(),
        readOption('apk'),
        readOption('major'),
    ]);
    return [...updates, apk, major];
}
