import { REPO_ROOT } from './config.ts';

export interface RunResult {
    exitCode: number;
    stdout: string;
    stderr: string;
}

interface RunOptions {
    stdin?: string;
    timeoutMs?: number;
    cwd?: string;
}

// The whole process group, because a grandchild (git's ssh, say) can hold the output open after its parent dies.
function killGroup(pid: number): void {
    try {
        process.kill(-pid, 'SIGKILL');
    } catch {
        // It finished in the meantime.
    }
}

// What timeout(1) exits with.
const TIMED_OUT = 124;

export async function run(command: string[], options: RunOptions = {}): Promise<RunResult> {
    const { stdin = '', timeoutMs = 30_000, cwd = REPO_ROOT } = options;
    const child = Bun.spawn(command, {
        cwd,
        stdin: new Blob([stdin]),
        stdout: 'pipe',
        stderr: 'pipe',
        detached: true,
    });
    let timedOut = false;
    const timer = setTimeout(() => {
        timedOut = true;
        killGroup(child.pid);
    }, timeoutMs);
    const [stdout, stderr, exitCode] = await Promise.all([
        new Response(child.stdout).text(),
        new Response(child.stderr).text(),
        child.exited,
    ]);
    clearTimeout(timer);
    return { exitCode: timedOut ? TIMED_OUT : exitCode, stdout, stderr };
}
