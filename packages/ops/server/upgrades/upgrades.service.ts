import { adviceService } from '../advice/advice.service.ts';
import { adviceFor } from '../advice/match.ts';
import { DATABASE_PATH } from '../config.ts';
import { readUpdates, type Updates } from '../dependencies/updates.ts';
import { ConflictError, NotFoundError, UpstreamError } from '../errors.ts';
import { run } from '../run.ts';
import { batchPrompt, type Upgrade } from './prompt.ts';
import { UpgradeStore } from './store.ts';
import { type AgentThread, batchBranch, listThreads, startThread } from './t3.ts';

const store = new UpgradeStore(DATABASE_PATH);
let starting = false;

function findUpgrade(branch: string, { pullRequests, waiting }: Updates): Upgrade {
    const open = pullRequests.find((entry) => entry.branch === branch);
    if (open) return { branch, title: open.title, changes: open.changes, pullRequest: open.number };

    const update = waiting.find((entry) => entry.branch === branch);
    if (!update) throw new NotFoundError(`Renovate no longer lists ${branch}. Refresh the page.`);
    return { branch, title: update.title, changes: update.changes, pullRequest: null };
}

async function fetchOrigin(): Promise<void> {
    const result = await run(['git', 'fetch', 'origin']);
    if (result.exitCode !== 0) throw new UpstreamError(`git fetch failed: ${result.stderr.trim()}`);
}

async function currentThread(): Promise<AgentThread | null> {
    const threadId = store.threadId();
    if (!threadId) return null;
    const threads = await listThreads();
    return threads.find((thread) => thread.threadId === threadId) ?? null;
}

async function startBatch(branches: string[]): Promise<void> {
    const current = await currentThread();
    if (current?.status === 'running') throw new ConflictError('An agent is already working on a batch.');

    const [updates, { plans, advice }] = await Promise.all([readUpdates(), adviceService.state()]);
    const upgrades = branches.map((branch) => findUpgrade(branch, updates));
    const items = upgrades.map((upgrade) => adviceFor(upgrade, advice)).filter((item) => item !== null);
    await fetchOrigin();

    const count = upgrades.length === 1 ? '1 update' : `${upgrades.length} updates`;
    const threadId = await startThread({
        title: `Upgrade and test ${count}`,
        branch: batchBranch(new Date()),
        prompt: batchPrompt(upgrades, plans, items),
    });
    store.save(threadId);
}

export const upgradesService = {
    current: currentThread,

    // Starting takes seconds, and two agents on one batch would only get in each other's way.
    async start(branches: string[]): Promise<void> {
        if (starting) throw new ConflictError('An agent is already starting.');
        starting = true;
        try {
            await startBatch(branches);
        } finally {
            starting = false;
        }
    },
};
