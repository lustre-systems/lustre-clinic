import { join } from 'node:path';
import { clinicsService } from '../clinics/clinics.service.ts';
import { listClinics } from '../clinics/inventory.ts';
import { DATA_DIR, DATABASE_PATH, REPO_ROOT } from '../config.ts';
import { ConflictError } from '../errors.ts';
import { deployBlockers, retryBlockers } from './blockers.ts';
import { parseChangelog, pendingEntries } from './changelog.ts';
import { type Checkout, readCheckout } from './git.ts';
import { type DeployStatus, jobStatus, readLog, startJob } from './job.ts';
import { type DeployAction, SHIP_ARGS } from './kinds.ts';
import { hasPasswordFile, PASSWORD_VARIABLE, writePasswordFile } from './password.ts';
import { DeployStore, type SavedDeploy } from './store.ts';
import { type DeployOption, readOptions } from './versions.ts';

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

async function readEntries(checkout: Checkout): Promise<string[]> {
    const source = await Bun.file(join(REPO_ROOT, 'CHANGELOG.md')).text();
    const sections = parseChangelog(source);
    if (!checkout.released) return pendingEntries(sections, checkout.lastRelease);
    const release = sections.find((section) => section.name === checkout.lastRelease);
    return release?.entries ?? [];
}

async function readPlan(): Promise<DeployPlan> {
    const [checkout, clinics, passwordFile] = await Promise.all([
        readCheckout(),
        listClinics(),
        hasPasswordFile(),
    ]);
    const entries = await readEntries(checkout);
    const options = checkout.released ? [] : await readOptions();
    const blockers = deployBlockers({ checkout, clinics: clinics.length, entries: entries.length });
    return { checkout, entries, options, blockers, passwordNeeded: !passwordFile };
}

async function expectedVersion(action: DeployAction): Promise<string> {
    if (action === 'retry') {
        const [checkout, clinics] = await Promise.all([readCheckout(), listClinics()]);
        const [blocker] = retryBlockers(clinics.length);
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

async function recheckWhenEnded(ended: Promise<number>): Promise<void> {
    await ended;
    try {
        await clinicsService.checkAll();
    } catch (error) {
        // The regular check runs again within minutes.
        console.error('clinic check after a deploy failed', error);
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
    const job = startJob({ command, directory: join(DATA_DIR, 'deploys'), env, secretPath });
    const { pid, logPath, exitPath, ended } = job;
    store.save({ pid, logPath, exitPath, action, version, startedAt: Date.now() });
    void recheckWhenEnded(ended);
}

async function describeRun(saved: SavedDeploy): Promise<DeployRun> {
    const { action, version, startedAt, logPath } = saved;
    const status = await jobStatus(saved);
    const log = await readLog(logPath);
    return { action, version, startedAt, status, log };
}

export const deployService = {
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
