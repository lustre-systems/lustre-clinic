import { REPO_ROOT } from './config.ts';

export interface RunResult {
    exitCode: number;
    stdout: string;
    stderr: string;
}

export async function run(command: string[], stdin = '', timeoutMs = 30_000): Promise<RunResult> {
    const child = Bun.spawn(command, {
        cwd: REPO_ROOT,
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
