import { delimiter, join } from 'node:path';
import { UpstreamError } from '../errors.ts';
import { type RunResult, run } from '../run.ts';
import { findElement, type Point } from './screen.ts';

// The same lookup as packages/app/scripts/waydroid.sh.
const ANDROID_HOME = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT ?? '/opt/android-sdk';
const ADB_PATH = [join(ANDROID_HOME, 'platform-tools'), process.env.PATH ?? ''].join(delimiter);
const ADB = Bun.which('adb', { PATH: ADB_PATH }) ?? 'adb';

const DEV_APP = 'com.lustre.clinic.dev';
const REMOTE_VIDEO = '/sdcard/lustre-walkthrough.mp4';
const POLL_MS = 1_000;
const FIND_TIMEOUT_MS = 20_000;
// screenrecord stops by itself after 3 minutes.
const RECORD_TIMEOUT_MS = 200_000;

async function waydroid(...args: string[]): Promise<string> {
    const result = await run(['waydroid', ...args]);
    return result.stdout;
}

function statusField(status: string, name: string): string | null {
    const line = status.split('\n').find((entry) => entry.startsWith(`${name}:`));
    return line?.slice(name.length + 1).trim() ?? null;
}

export async function isSessionRunning(): Promise<boolean> {
    const status = await waydroid('status');
    return statusField(status, 'Session') === 'RUNNING';
}

export async function stopSession(): Promise<void> {
    await waydroid('session', 'stop');
}

export async function readSerial(): Promise<string> {
    const status = await waydroid('status');
    const address = statusField(status, 'IP address');
    if (!address || address === 'UNKNOWN') throw new UpstreamError('Waydroid has no IP address.');
    return `${address}:5555`;
}

/** The Waydroid phone, through adb. */
export class Device {
    constructor(private readonly serial: string) {}

    private async adb(...args: string[]): Promise<RunResult> {
        return run([ADB, '-s', this.serial, ...args]);
    }

    private async shell(command: string): Promise<string> {
        const result = await this.adb('shell', command);
        if (result.exitCode !== 0) {
            throw new UpstreamError(`Waydroid: ${result.stderr.trim() || result.stdout.trim() || command}`);
        }
        return result.stdout;
    }

    async assertAppInstalled(): Promise<void> {
        const packages = await this.shell('pm list packages');
        const installed = packages.split('\n').some((line) => line.trim() === `package:${DEV_APP}`);
        if (!installed) {
            throw new UpstreamError('The dev app is not on Waydroid. Run `bun waydroid:build` once.');
        }
    }

    async openApp(metroPort: number): Promise<void> {
        const bundle = encodeURIComponent(`http://localhost:${metroPort}`);
        const link = `exp+lustre-clinic://expo-development-client/?url=${bundle}&disableOnboarding=1`;
        await this.closeApp();
        await this.shell(`am start -a android.intent.action.VIEW -d '${link}' ${DEV_APP}`);
    }

    private async closeApp(): Promise<RunResult> {
        return this.adb('shell', `am force-stop ${DEV_APP}`);
    }

    /** Never throws, so it cannot hide why a recording failed. */
    async leave(metroPort: number): Promise<void> {
        await this.closeApp();
        await this.adb('reverse', '--remove', `tcp:${metroPort}`);
    }

    /** The first of these testIDs to show up. */
    async waitFor(testIds: string[], timeoutMs = FIND_TIMEOUT_MS): Promise<{ testId: string; at: Point }> {
        const deadline = Date.now() + timeoutMs;
        while (Date.now() < deadline) {
            // The dump fails while something on screen is moving, so an empty one is only a reason to look again.
            const { stdout } = await this.adb('exec-out', 'uiautomator', 'dump', '/dev/tty');
            for (const testId of testIds) {
                const at = findElement(stdout, testId);
                if (at) return { testId, at };
            }
            await Bun.sleep(POLL_MS);
        }
        throw new UpstreamError(`The app never showed ${testIds.join(' or ')}.`);
    }

    async tap({ x, y }: Point): Promise<void> {
        await this.shell(`input tap ${x} ${y}`);
    }

    /** Records the screen while `scene` plays, then saves the video to `path`. */
    async record(path: string, scene: () => Promise<void>): Promise<void> {
        const command = [ADB, '-s', this.serial, 'shell', `screenrecord --bit-rate 6000000 ${REMOTE_VIDEO}`];
        // run() reports a failure in its result, so a scene that fails first leaves no unhandled rejection.
        const recording = run(command, { timeoutMs: RECORD_TIMEOUT_MS });
        try {
            await Bun.sleep(POLL_MS);
            await scene();
        } finally {
            // SIGINT lets it finish the file.
            await this.adb('shell', 'pkill -INT screenrecord');
        }
        const recorded = await recording;
        if (recorded.exitCode !== 0) {
            throw new UpstreamError(`Could not record the screen: ${recorded.stderr.trim() || 'timed out'}`);
        }
        const pulled = await this.adb('pull', REMOTE_VIDEO, path);
        await this.adb('shell', `rm -f ${REMOTE_VIDEO}`);
        if (pulled.exitCode !== 0)
            throw new UpstreamError(`Could not copy the video: ${pulled.stderr.trim()}`);
    }
}
