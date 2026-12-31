import { join } from 'node:path';
import { clinicsService } from '../clinics/clinics.service.ts';
import { listClinics } from '../clinics/inventory.ts';
import { DATA_DIR, DATABASE_PATH, REPO_ROOT } from '../config.ts';
import { ConflictError } from '../errors.ts';
import { deployBlockers, retryBlockers } from './blockers.ts';
import {
    type ChangelogGroup,
    type ChangelogSection,
    cutVersion,
    filledGroups,
    parseChangelog,
    pendingSections,
} from './changelog.ts';
import { type CustomLimits, customRefusal } from './customVersion.ts';
import { type Checkout, readCheckout } from './git.ts';
import { type DeployStatus, jobStatus, readLog, startJob, stopJob } from './job.ts';
import { type Release, shipArgs } from './kinds.ts';
import { hasPasswordFile, PASSWORD_VARIABLE, removePasswordFile, writePasswordFile } from './password.ts';
import { DeployStore, type SavedDeploy } from './store.ts';
import { type DeployOption, type NextRelease, onlyCutVersion, readNextRelease } from './versions.ts';

const store = new DeployStore(DATABASE_PATH);
const NOTHING_NEXT: NextRelease = { apk: false, options: [] };
let starting = false;

interface DeployPlan {
    checkout: Checkout;
    changes: ChangelogGroup[];
    /** Whether this goes out as an APK or over the air. */
    apk: boolean;
    options: DeployOption[];
    custom: CustomLimits;
    blockers: string[];
    passwordNeeded: boolean;
}

interface DeployRun {
    /** Null sends the newest release again. */
    release: Release | null;
    version: string;
    startedAt: number;
    status: DeployStatus;
    log: string;
}

interface DeployRequest {
    /** Null sends the newest release again. */
    release: Release | null;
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
    const changes = sections.flatMap(filledGroups);
    const next = checkout.released ? NOTHING_NEXT : await readNextRelease();
    const cut = cutVersion(sections);
    const options = next.options.map((option) => onlyCutVersion(option, cut));
    const blockers = deployBlockers({ checkout, clinics: clinics.length, changes: changes.length });
    const lowest = next.options.find((option) => option.bump === 'patch')?.version ?? null;
    const custom = { lowest, cut };
    return { checkout, changes, apk: next.apk, options, custom, blockers, passwordNeeded: !passwordFile };
}

async function expectedVersion({ release, version }: DeployRequest): Promise<string> {
    if (!release) {
        const [checkout, clinics] = await Promise.all([readCheckout(), listClinics()]);
        const [blocker] = retryBlockers(checkout, clinics.length);
        if (blocker) throw new ConflictError(blocker);
        if (!checkout.lastRelease) throw new ConflictError('There is no release to send again.');
        return checkout.lastRelease;
    }

    const { checkout, blockers, apk, options, custom } = await readPlan();
    if (checkout.released) throw new ConflictError('This commit is already released.');
    if (blockers[0]) throw new ConflictError(blockers[0]);
    if (apk !== release.apk) {
        const carrier = apk ? 'as a new APK' : 'over the air';
        throw new ConflictError(`This would now go out ${carrier}. Refresh the page.`);
    }
    if (release.bump === 'custom') {
        const refusal = customRefusal(version, custom);
        if (refusal) throw new ConflictError(refusal);
        return version;
    }
    const option = options.find((entry) => entry.bump === release.bump);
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

async function launch(request: DeployRequest): Promise<void> {
    const { release, version, password } = request;
    const saved = store.read();
    if (saved && (await jobStatus(saved)) === 'running') {
        throw new ConflictError('A deploy is already running.');
    }
    const expected = await expectedVersion(request);
    if (expected !== version) {
        throw new ConflictError(`This would now ship ${expected}, not ${version}. Refresh the page.`);
    }
    if (!password && !(await hasPasswordFile())) {
        throw new ConflictError('The clinic server’s sudo password is needed.');
    }

    const secretPath = password ? await writePasswordFile(password) : null;
    const env = secretPath ? { ...process.env, [PASSWORD_VARIABLE]: secretPath } : process.env;
    const command = ['bun', 'scripts/ship.ts', ...shipArgs(release, version)];
    let started: number | null = null;
    try {
        const job = startJob({ command, directory: join(DATA_DIR, 'deploys'), env, secretPath });
        const { pid, logPath, exitPath, ended } = job;
        started = pid;
        store.save({ pid, logPath, exitPath, secretPath, release, version, startedAt: Date.now() });
        void finishUp(ended, secretPath);
    } catch (error) {
        // A deploy nobody can see must not go on.
        if (started) stopJob(started);
        await removePasswordFile(secretPath);
        throw error;
    }
}

async function describeRun(saved: SavedDeploy): Promise<DeployRun> {
    const { release, version, startedAt, logPath } = saved;
    const status = await jobStatus(saved);
    const log = await readLog(logPath);
    return { release, version, startedAt, status, log };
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
