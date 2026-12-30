import { join } from 'node:path';
import { clinicsService } from '../clinics/clinics.service.ts';
import { listClinics } from '../clinics/inventory.ts';
import { DATA_DIR, DATABASE_PATH, REPO_ROOT } from '../config.ts';
import { ConflictError } from '../errors.ts';
import { deployBlockers, retryBlockers } from './blockers.ts';
import { type ChangelogSection, cutVersion, parseChangelog, pendingSections } from './changelog.ts';
import { type Checkout, readCheckout } from './git.ts';
import { type DeployStatus, jobStatus, readLog, startJob, stopJob } from './job.ts';
import { type DeployAction, SHIP_ARGS } from './kinds.ts';
import { hasPasswordFile, PASSWORD_VARIABLE, removePasswordFile, writePasswordFile } from './password.ts';
import { DeployStore, type SavedDeploy } from './store.ts';
import { type DeployOption, onlyCutVersion, readOptions } from './versions.ts';

const store = new DeployStore(DATABASE_PATH);
let starting = false;

interface DeployPlan {
    checkout: Checkout;
    entries: string[];
    options: DeployOption[];
    blockers: string[];
    passwordNeeded: boolean;
}

interface DeployRun {
    action: DeployAction;
    version: string;
    startedAt: number;
    status: DeployStatus;
    log: string;
}

interface DeployRequest {
    action: DeployAction;
    /** What the page said would ship. */
    version: string;
    password: string | null;
}

async function readSections(checkout: Checkout): Promise<ChangelogSection[]> {
    const source = await Bun.file(join(REPO_ROOT, 'CHANGELOG.md')).text();
    const sections = parseChangelog(source);
    if (!checkout.released) return pendingSections(sections, checkout.lastRelease);
    return sections.filter((section) => section.name === checkout.lastRelease);
}

async function readPlan(): Promise<DeployPlan> {
    const [checkout, clinics, passwordFile] = await Promise.all([
        readCheckout(),
        listClinics(),
        hasPasswordFile(),
    ]);
    const sections = await readSections(checkout);
    const entries = sections.flatMap((section) => section.entries);
    const possible = checkout.released ? [] : await readOptions();
    const cut = cutVersion(sections);
    const options = possible.map((option) => onlyCutVersion(option, cut));
    const blockers = deployBlockers({ checkout, clinics: clinics.length, entries: entries.length });
    return { checkout, entries, options, blockers, passwordNeeded: !passwordFile };
}

async function expectedVersion(action: DeployAction): Promise<string> {
    if (action === 'retry') {
        const [checkout, clinics] = await Promise.all([readCheckout(), listClinics()]);
        const [blocker] = retryBlockers(checkout, clinics.length);
        if (blocker) throw new ConflictError(blocker);
        if (!checkout.lastRelease) throw new ConflictError('There is no release to send again.');
        return checkout.lastRelease;
    }

    const { checkout, blockers, options } = await readPlan();
    if (checkout.released) throw new ConflictError('This commit is already released.');
    if (blockers[0]) throw new ConflictError(blockers[0]);
    const option = options.find((entry) => entry.kind === action);
    if (!option?.version) throw new ConflictError(option?.refusal ?? 'This cannot ship now.');
    return option.version;
}

async function finishUp(ended: Promise<number>, secretPath: string | null): Promise<void> {
    await ended;
    try {
        // job.sh deletes it too, unless it was killed.
        await removePasswordFile(secretPath);
        await clinicsService.checkAll();
    } catch (error) {
        // The regular check runs again within minutes.
        console.error('tidying up after a deploy failed', error);
    }
}

async function launch({ action, version, password }: DeployRequest): Promise<void> {
    const saved = store.read();
    if (saved && (await jobStatus(saved)) === 'running') {
        throw new ConflictError('A deploy is already running.');
    }
    const expected = await expectedVersion(action);
    if (expected !== version) {
        throw new ConflictError(`This would now ship ${expected}, not ${version}. Refresh the page.`);
    }
    if (!password && !(await hasPasswordFile())) {
        throw new ConflictError('The clinic server’s sudo password is needed.');
    }

    const secretPath = password ? await writePasswordFile(password) : null;
    const env = secretPath ? { ...process.env, [PASSWORD_VARIABLE]: secretPath } : process.env;
    const command = ['bun', 'scripts/ship.ts', ...SHIP_ARGS[action]];
    let started: number | null = null;
    try {
        const job = startJob({ command, directory: join(DATA_DIR, 'deploys'), env, secretPath });
        const { pid, logPath, exitPath, ended } = job;
        started = pid;
        store.save({ pid, logPath, exitPath, secretPath, action, version, startedAt: Date.now() });
        void finishUp(ended, secretPath);
    } catch (error) {
        // A deploy nobody can see must not go on.
        if (started) stopJob(started);
        await removePasswordFile(secretPath);
        throw error;
    }
}

async function describeRun(saved: SavedDeploy): Promise<DeployRun> {
    const { action, version, startedAt, logPath } = saved;
    const status = await jobStatus(saved);
    const log = await readLog(logPath);
    return { action, version, startedAt, status, log };
}

export const deployService = {
    /** For a deploy that was killed while the dashboard was closed. */
    async removeLeftoverPassword(): Promise<void> {
        const saved = store.read();
        if (!saved || (await jobStatus(saved)) === 'running') return;
        await removePasswordFile(saved.secretPath);
    },

    plan: readPlan,

    async current(): Promise<DeployRun | null> {
        const saved = store.read();
        return saved ? describeRun(saved) : null;
    },

    async start(request: DeployRequest): Promise<void> {
        if (starting) throw new ConflictError('A deploy is already starting.');
        starting = true;
        try {
            await launch(request);
        } finally {
            starting = false;
        }
    },
};
