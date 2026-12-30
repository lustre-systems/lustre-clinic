import { DATABASE_PATH, PLANS_PATH } from '../config.ts';
import { readAudit, type VulnerablePackage } from '../dependencies/audit.ts';
import { readUpdates } from '../dependencies/updates.ts';
import { type VersionChange, versionKey } from '../dependencies/versions.ts';
import { UpstreamError } from '../errors.ts';
import { run } from '../run.ts';
import { askClaude } from './claude.ts';
import { coversEachOnce } from './match.ts';
import { advicePrompt, type Candidate } from './prompt.ts';
import { AdviceStore, type SavedAdvice } from './store.ts';

const MAX_FILES = 8;

const store = new AdviceStore(DATABASE_PATH);
let running = false;
let lastError: string | null = null;

interface AdviceState {
    running: boolean;
    error: string | null;
    plans: string;
    advice: SavedAdvice | null;
}

async function filesImporting(name: string): Promise<string[]> {
    const imports = [`from '${name}'`, `from '${name}/`];
    const patterns = imports.flatMap((text) => ['-e', text]);
    // git grep exits 1 when nothing matches, which is an answer here.
    const result = await run(['git', 'grep', '-lF', ...patterns, '--', '*.ts', '*.tsx']);
    const files = result.stdout.split('\n').filter(Boolean);
    return files.slice(0, MAX_FILES);
}

async function toCandidate(
    update: { branch: string; title: string; changes: VersionChange[] },
    audit: VulnerablePackage[],
): Promise<Candidate> {
    const usedIn: Candidate['usedIn'] = {};
    const vulnerable: Candidate['vulnerable'] = {};
    for (const { name } of update.changes) {
        usedIn[name] = await filesImporting(name);
        const found = audit.find((entry) => entry.name === name);
        if (found) vulnerable[name] = found.severity;
    }
    return { branch: update.branch, title: update.title, changes: update.changes, usedIn, vulnerable };
}

async function readPlans(): Promise<string> {
    return Bun.file(PLANS_PATH).text();
}

async function createAdvice(): Promise<SavedAdvice> {
    const [updates, audit, plans] = await Promise.all([readUpdates(), readAudit(), readPlans()]);
    const open = [...updates.pullRequests, ...updates.waiting];

    const candidates: Candidate[] = [];
    const versions: Record<string, string> = {};
    for (const update of open) {
        const candidate = await toCandidate(update, audit);
        candidates.push(candidate);
        versions[update.branch] = versionKey(update.changes);
    }

    const today = new Date().toISOString().slice(0, 10);
    const prompt = advicePrompt(candidates, plans, today);
    const advice = await askClaude(prompt);
    const branches = candidates.map((candidate) => candidate.branch);
    if (!coversEachOnce(advice.items, branches)) {
        throw new UpstreamError('Claude did not sort every update. Sort again.');
    }
    return { ...advice, at: Date.now(), plans, versions };
}

async function runAdvice(): Promise<void> {
    try {
        const advice = await createAdvice();
        store.save(advice);
    } catch (error) {
        console.error('advice failed', error);
        lastError = error instanceof Error ? error.message : 'Unknown error';
    } finally {
        running = false;
    }
}

export const adviceService = {
    async state(): Promise<AdviceState> {
        return { running, error: lastError, plans: await readPlans(), advice: store.read() };
    },

    // Takes minutes, so it runs on its own and the page polls state().
    start(): void {
        if (running) return;
        running = true;
        lastError = null;
        void runAdvice();
    },

    async savePlans(plans: string): Promise<void> {
        await Bun.write(PLANS_PATH, `${plans.trim()}\n`);
    },
};
