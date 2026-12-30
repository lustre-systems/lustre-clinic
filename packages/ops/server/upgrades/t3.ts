import { z } from 'zod';
import { REPO_ROOT } from '../config.ts';
import { UpstreamError } from '../errors.ts';
import { run } from '../run.ts';

const threadSchema = z.object({ threadId: z.string(), link: z.string(), status: z.string() });
const listSchema = z.array(threadSchema);
const startedSchema = z.object({ threadId: z.string() });

export type AgentThread = z.infer<typeof threadSchema>;

interface NewThread {
    title: string;
    branch: string;
    prompt: string;
}

async function t3(args: string[], stdin = ''): Promise<string> {
    const result = await run(['t3', 'thread', ...args], { stdin, timeoutMs: 120_000 });
    if (result.exitCode !== 0) {
        throw new UpstreamError(`T3 Code: ${result.stderr.trim() || result.stdout.trim() || 'timed out'}`);
    }
    return result.stdout;
}

// The time keeps a new batch from colliding with the last one's branch.
export function batchBranch(now: Date): string {
    const stamp = now.toISOString().slice(0, 16).replace(/\D/g, '');
    return `upgrade/batch-${stamp}`;
}

export function parseStarted(output: string): string {
    return startedSchema.parse(JSON.parse(output)).threadId;
}

export async function startThread({ title, branch, prompt }: NewThread): Promise<string> {
    const place = ['--worktree', 'origin/main', '--branch', branch];
    const output = await t3(['start', '--title', title, ...place, '--json', REPO_ROOT, '-'], prompt);
    return parseStarted(output);
}

export async function listThreads(): Promise<AgentThread[]> {
    const output = await t3(['list', '--project', REPO_ROOT, '--json']);
    return listSchema.parse(JSON.parse(output));
}
