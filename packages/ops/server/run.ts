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

export async function run(command: string[], options: RunOptions = {}): Promise<RunResult> {
    const { stdin = '', timeoutMs = 30_000, cwd = REPO_ROOT } = options;
    const child = Bun.spawn(command, {
        cwd,
        stdin: new Blob([stdin]),
        stdout: 'pipe',
        stderr: 'pipe',
        timeout: timeoutMs,
    });
    const [stdout, stderr, exitCode] = await Promise.all([
        new Response(child.stdout).text(),
        new Response(child.stderr).text(),
        child.exited,
    ]);
    return { exitCode, stdout, stderr };
}
