import { z } from 'zod';
import { procedure, router } from '../trpc.ts';
import { readAudit } from './audit.ts';
import { readDashboardIssue, readUpdatePullRequests, writeIssueBody } from './github.ts';
import { parseDependencies, parseWaitingUpdates, tickBranch } from './renovate.ts';

const branchInput = z.object({ branch: z.string() });

async function readUpdates() {
    const [issue, pullRequests] = await Promise.all([readDashboardIssue(), readUpdatePullRequests()]);
    return {
        issueUrl: issue.url,
        updatedAt: issue.updatedAt,
        pullRequests,
        waiting: parseWaitingUpdates(issue.body),
        dependencies: parseDependencies(issue.body),
    };
}

async function requestUpdate(branch: string): Promise<void> {
    // Read again first: Renovate rewrites the body, and a stale copy would undo its changes.
    const issue = await readDashboardIssue();
    const body = tickBranch(issue.body, branch);
    await writeIssueBody(issue.number, body);
}

export const dependenciesRouter = router({
    updates: procedure.query(readUpdates),
    audit: procedure.query(readAudit),
    requestUpdate: procedure.input(branchInput).mutation(({ input }) => requestUpdate(input.branch)),
});
