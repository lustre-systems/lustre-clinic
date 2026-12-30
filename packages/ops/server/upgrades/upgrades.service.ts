import { adviceService } from '../advice/advice.service.ts';
import { DATABASE_PATH } from '../config.ts';
import { readUpdates } from '../dependencies/updates.ts';
import { NotFoundError, UpstreamError } from '../errors.ts';
import { run } from '../run.ts';
import { type Upgrade, upgradePrompt } from './prompt.ts';
import { UpgradeStore } from './store.ts';
import { type AgentThread, listThreads, startThread } from './t3.ts';

const store = new UpgradeStore(DATABASE_PATH);

async function findUpgrade(branch: string): Promise<Upgrade> {
    const { pullRequests, waiting } = await readUpdates();
    const open = pullRequests.find((entry) => entry.branch === branch);
    if (open) return { branch, title: open.title, changes: open.changes, pullRequest: open.number };

    const update = waiting.find((entry) => entry.branch === branch);
    if (!update) throw new NotFoundError(`Renovate no longer lists ${branch}. Refresh the page.`);
    return { branch, title: update.title, changes: update.changes, pullRequest: null };
}

// The time keeps a second try from colliding with the first one's branch.
export function worktreeBranch(renovateBranch: string, now: Date): string {
    const name = renovateBranch.replace(/^renovate\//, '');
    const stamp = now.toISOString().slice(0, 16).replace(/\D/g, '');
    return `upgrade/${name}-${stamp}`;
}

async function fetchMain(): Promise<void> {
    const result = await run(['git', 'fetch', 'origin']);
    if (result.exitCode !== 0) throw new UpstreamError(`git fetch failed: ${result.stderr.trim()}`);
}

export const upgradesService = {
    async threads(): Promise<Record<string, AgentThread>> {
        const started = store.all();
        if (started.length === 0) return {};

        const threads = await listThreads();
        const byBranch: Record<string, AgentThread> = {};
        for (const { branch, threadId } of started) {
            const thread = threads.find((entry) => entry.threadId === threadId);
            if (thread) byBranch[branch] = thread;
        }
        return byBranch;
    },

    async start(branch: string): Promise<void> {
        const [upgrade, { plans, advice }] = await Promise.all([findUpgrade(branch), adviceService.state()]);
        await fetchMain();

        const item = advice?.items.find((entry) => entry.branch === branch);
        const threadId = await startThread({
            title: `Upgrade: ${upgrade.title}`,
            branch: worktreeBranch(branch, new Date()),
            prompt: upgradePrompt(upgrade, plans, item),
        });
        store.save({ branch, threadId });
    },
};
