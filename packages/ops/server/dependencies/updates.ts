import {
    type DashboardIssue,
    readDashboardIssue,
    readUpdatePullRequests,
    type UpdatePullRequest,
    writeIssueBody,
} from './github.ts';
import {
    type Dependency,
    parseDependencies,
    parseWaitingUpdates,
    tickBranch,
    type WaitingUpdate,
} from './renovate.ts';

export interface Updates {
    issueUrl: DashboardIssue['url'];
    updatedAt: DashboardIssue['updatedAt'];
    pullRequests: UpdatePullRequest[];
    waiting: WaitingUpdate[];
    dependencies: Dependency[];
}

export async function readUpdates(): Promise<Updates> {
    const [issue, pullRequests] = await Promise.all([readDashboardIssue(), readUpdatePullRequests()]);
    return {
        issueUrl: issue.url,
        updatedAt: issue.updatedAt,
        pullRequests,
        waiting: parseWaitingUpdates(issue.body),
        dependencies: parseDependencies(issue.body),
    };
}

export async function requestUpdate(branch: string): Promise<void> {
    // Read again first: Renovate rewrites the body, and a stale copy would undo its changes.
    const issue = await readDashboardIssue();
    const body = tickBranch(issue.body, branch);
    await writeIssueBody(issue.number, body);
}
