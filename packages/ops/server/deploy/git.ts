import { UpstreamError } from '../errors.ts';
import { run } from '../run.ts';

const RELEASE_TAGS = 'v[0-9]*';

export interface Checkout {
    commit: string;
    branch: string;
    dirty: boolean;
    /** The newest release at or before HEAD, without the `v`. */
    lastRelease: string | null;
    /** HEAD itself is that release, so there is nothing new to build. */
    released: boolean;
}

async function git(...args: string[]): Promise<string> {
    const result = await run(['git', ...args]);
    if (result.exitCode !== 0) throw new UpstreamError(`git ${args[0]} failed: ${result.stderr.trim()}`);
    return result.stdout.trim();
}

async function lastTag(): Promise<string | null> {
    // git describe fails when there is no tag yet, which is an answer here.
    const result = await run(['git', 'describe', '--tags', '--abbrev=0', '--match', RELEASE_TAGS]);
    return result.exitCode === 0 ? result.stdout.trim() : null;
}

export async function readCheckout(): Promise<Checkout> {
    const [commit, branch, status, tag, tagsHere] = await Promise.all([
        git('rev-parse', '--short', 'HEAD'),
        git('branch', '--show-current'),
        git('status', '--porcelain'),
        lastTag(),
        git('tag', '--points-at', 'HEAD', '--list', RELEASE_TAGS),
    ]);
    return {
        commit,
        branch,
        dirty: status !== '',
        lastRelease: tag?.replace(/^v/, '') ?? null,
        released: tagsHere !== '',
    };
}
