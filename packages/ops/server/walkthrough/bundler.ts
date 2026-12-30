import { closeSync, openSync } from 'node:fs';
import { REPO_ROOT } from '../config.ts';
import { UpstreamError } from '../errors.ts';

const SCRIPT = 'packages/app/scripts/waydroid.sh';
// Away from 8081, so a bundler already open for another checkout keeps running.
export const METRO_PORT = 8097;
const START_TIMEOUT_MS = 180_000;
const POLL_MS = 1_000;

export interface Bundler {
    stop: () => void;
}

async function isAnswering(): Promise<boolean> {
    try {
        const response = await fetch(`http://localhost:${METRO_PORT}/status`, {
            signal: AbortSignal.timeout(POLL_MS),
        });
        return response.ok;
    } catch {
        // Not listening yet.
        return false;
    }
}

/** Starts Waydroid if it is down, then Metro with the walkthrough on screen instead of the clinic. */
export async function startBundler(versions: string[], logPath: string): Promise<Bundler> {
    // Another checkout's slides would end up in the video.
    if (await isAnswering()) throw new UpstreamError(`Another bundler is already on port ${METRO_PORT}.`);

    const log = openSync(logPath, 'w');
    const child = Bun.spawn(['bash', SCRIPT, '--start'], {
        cwd: REPO_ROOT,
        env: {
            ...process.env,
            CI: '1',
            METRO_PORT: String(METRO_PORT),
            EXPO_PUBLIC_WALKTHROUGH: versions.join(','),
        },
        stdin: 'ignore',
        stdout: log,
        stderr: log,
        detached: true,
    });
    closeSync(log);

    const stop = () => {
        try {
            process.kill(-child.pid, 'SIGTERM');
        } catch {
            // It already ended.
        }
    };

    const deadline = Date.now() + START_TIMEOUT_MS;
    while (Date.now() < deadline && child.exitCode === null) {
        if (await isAnswering()) return { stop };
        await Bun.sleep(POLL_MS);
    }
    stop();
    throw new UpstreamError(`Waydroid or the bundler did not start. See ${logPath}`);
}
