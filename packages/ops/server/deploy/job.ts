import { closeSync, mkdirSync, openSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { REPO_ROOT } from '../config.ts';
import type { SavedDeploy } from './store.ts';

const JOB_SCRIPT = resolve(import.meta.dirname, '../../scripts/job.sh');
const LOG_TAIL_CHARACTERS = 20_000;
// Colors and cursor moves, which a page cannot show.
// biome-ignore lint/suspicious/noControlCharactersInRegex: the escape character is what starts them
const TERMINAL_CODES = /\u001b\[[0-9;?]*[A-Za-z]/g;

export type DeployStatus = 'running' | 'succeeded' | 'failed' | 'interrupted';

interface JobOptions {
    command: string[];
    directory: string;
    env: Record<string, string | undefined>;
    secretPath: string | null;
}

export interface Job {
    pid: number;
    logPath: string;
    exitPath: string;
    ended: Promise<number>;
}

export function startJob({ command, directory, env, secretPath }: JobOptions): Job {
    mkdirSync(directory, { recursive: true });
    const name = String(Date.now());
    const logPath = join(directory, `${name}.log`);
    const exitPath = join(directory, `${name}.exit`);
    const log = openSync(logPath, 'a', 0o600);
    const child = Bun.spawn(['bash', JOB_SCRIPT, exitPath, secretPath ?? '', ...command], {
        cwd: REPO_ROOT,
        env,
        stdin: 'ignore',
        stdout: log,
        stderr: log,
        detached: true,
    });
    child.unref();
    closeSync(log);
    return { pid: child.pid, logPath, exitPath, ended: child.exited };
}

export function stopJob(pid: number): void {
    try {
        process.kill(-pid, 'SIGKILL');
    } catch {
        // It already ended.
    }
}

function isAlive(pid: number): boolean {
    try {
        process.kill(pid, 0);
        return true;
    } catch {
        return false;
    }
}

export async function jobStatus({ pid, exitPath }: SavedDeploy): Promise<DeployStatus> {
    // Before the exit file: a job that ends between the two checks has written it by then.
    const alive = isAlive(pid);
    const exit = Bun.file(exitPath);
    if (await exit.exists()) {
        const code = await exit.text();
        return code.trim() === '0' ? 'succeeded' : 'failed';
    }
    return alive ? 'running' : 'interrupted';
}

/** Keeps what a terminal would show: after a carriage return the line is written over. */
export function readableLog(raw: string): string {
    const lines: string[] = [];
    for (const line of raw.replace(TERMINAL_CODES, '').split('\n')) {
        const shown = line.replace(/\r+$/, '').split('\r').at(-1);
        lines.push(shown ?? '');
    }
    return lines.join('\n').trim();
}

export async function readLog(path: string): Promise<string> {
    const file = Bun.file(path);
    if (!(await file.exists())) return '';
    const text = await file.text();
    return readableLog(text.slice(-LOG_TAIL_CHARACTERS));
}
