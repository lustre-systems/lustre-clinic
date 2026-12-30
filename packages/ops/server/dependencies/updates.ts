import {
    type DashboardIssue,
    readDashboardIssue,
    readUpdatePullRequests,
    type UpdatePullRequest,
    writeIssueBody,
} from './github.ts';
import { parseWaitingUpdates, tickBranch, type WaitingUpdate } from './renovate.ts';

export interface Updates {
    issueUrl: DashboardIssue['url'];
    updatedAt: DashboardIssue['updatedAt'];
    pullRequests: UpdatePullRequest[];
    waiting: WaitingUpdate[];
}

/** The two are read separately, so an update whose pull request just opened can still be in the issue's list. */
export function withoutPullRequest<T extends { branch: string }>(
    waiting: T[],
    pullRequests: { branch: string }[],
): T[] {
    const open = pullRequests.map((pullRequest) => pullRequest.branch);
    return waiting.filter((update) => !open.includes(update.branch));
}

export async function readUpdates(): Promise<Updates> {
    const [issue, pullRequests] = await Promise.all([readDashboardIssue(), readUpdatePullRequests()]);
    return {
        issueUrl: issue.url,
        updatedAt: issue.updatedAt,
        pullRequests,
        waiting: withoutPullRequest(parseWaitingUpdates(issue.body), pullRequests),
    };
}

async function tickInIssue(branch: string): Promise<void> {
    // Read again first: Renovate rewrites the body, and a stale copy would undo its changes.
    const issue = await readDashboardIssue();
    const body = tickBranch(issue.body, branch);
    await writeIssueBody(issue.number, body);
}

let lastRequest: Promise<void> = Promise.resolve();

// One at a time: each writes the whole issue body, so two at once would undo each other's tick.
export function requestUpdate(branch: string): Promise<void> {
    const request = lastRequest.then(() => tickInIssue(branch));
    lastRequest = request.catch(() => undefined);
    return request;
}
