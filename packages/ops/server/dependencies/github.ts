import { z } from 'zod';
import { NotFoundError, UpstreamError } from '../errors.ts';
import { run } from '../run.ts';
import { parsePullRequestChanges } from './renovate.ts';
import type { VersionChange } from './versions.ts';

// Set in renovate.json.
const DASHBOARD_TITLE = 'Dependency dashboard';
const RENOVATE = 'app/renovate';

const issueSchema = z.object({
    number: z.number(),
    title: z.string(),
    url: z.string(),
    updatedAt: z.string(),
    body: z.string(),
});

// A check run has a status and conclusion; a commit status has only a state.
const checkSchema = z.object({
    status: z.string().optional(),
    conclusion: z.string().nullish(),
    state: z.string().optional(),
});

const pullRequestSchema = z.object({
    number: z.number(),
    title: z.string(),
    url: z.string(),
    headRefName: z.string(),
    body: z.string(),
    mergeable: z.string(),
    labels: z.array(z.object({ name: z.string() })),
    statusCheckRollup: z.array(checkSchema),
});

export type DashboardIssue = z.infer<typeof issueSchema>;
export type Check = z.infer<typeof checkSchema>;
export type CiState = 'passing' | 'failing' | 'pending' | 'none';

export interface UpdatePullRequest {
    number: number;
    title: string;
    url: string;
    branch: string;
    changes: VersionChange[];
    ci: CiState;
    conflicts: boolean;
    security: boolean;
}

const FAILED = ['FAILURE', 'ERROR', 'TIMED_OUT', 'CANCELLED', 'ACTION_REQUIRED', 'STARTUP_FAILURE'];
const RUNNING = ['PENDING', 'EXPECTED', 'QUEUED', 'IN_PROGRESS', 'WAITING', 'REQUESTED'];

export function ciState(checks: Check[]): CiState {
    if (checks.length === 0) return 'none';
    const outcomes = checks.map((check) => check.conclusion || check.state || check.status || 'PENDING');
    if (outcomes.some((outcome) => FAILED.includes(outcome))) return 'failing';
    if (outcomes.some((outcome) => RUNNING.includes(outcome))) return 'pending';
    return 'passing';
}

async function gh(args: string[], stdin = ''): Promise<string> {
    const result = await run(['gh', ...args], { stdin });
    if (result.exitCode !== 0) {
        throw new UpstreamError(`GitHub request failed: ${result.stderr.trim() || 'timed out'}`);
    }
    return result.stdout;
}

export async function readDashboardIssue(): Promise<DashboardIssue> {
    const fields = 'number,title,url,updatedAt,body';
    const output = await gh(['issue', 'list', '--state', 'open', '--limit', '200', '--json', fields]);
    const issues = z.array(issueSchema).parse(JSON.parse(output));
    const dashboard = issues.find((issue) => issue.title === DASHBOARD_TITLE);
    if (!dashboard) throw new NotFoundError(`No open issue called "${DASHBOARD_TITLE}"`);
    return dashboard;
}

export async function writeIssueBody(number: number, body: string): Promise<void> {
    await gh(['issue', 'edit', String(number), '--body-file', '-'], body);
}

export async function readUpdatePullRequests(): Promise<UpdatePullRequest[]> {
    const fields = 'number,title,url,headRefName,body,mergeable,labels,statusCheckRollup';
    const output = await gh(['pr', 'list', '--author', RENOVATE, '--state', 'open', '--json', fields]);
    const pullRequests = z.array(pullRequestSchema).parse(JSON.parse(output));
    return pullRequests.map((pr) => ({
        number: pr.number,
        title: pr.title.replace(/^chore\(deps\): /, ''),
        url: pr.url,
        branch: pr.headRefName,
        changes: parsePullRequestChanges(pr.body),
        ci: ciState(pr.statusCheckRollup),
        conflicts: pr.mergeable === 'CONFLICTING',
        security: pr.labels.some((label) => label.name === 'security'),
    }));
}
