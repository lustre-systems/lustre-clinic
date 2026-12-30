import type { CiState, UpdatePullRequest } from '../../server/dependencies/github.ts';
import { Badge, ExternalLink, Note, Section, type Tone } from './ui.tsx';

const CI: Record<CiState, { label: string; tone: Tone }> = {
    passing: { label: 'CI passing', tone: 'success' },
    failing: { label: 'CI failing', tone: 'danger' },
    pending: { label: 'CI running', tone: 'accent' },
    none: { label: 'No CI', tone: 'neutral' },
};

function PullRequestRow({ pullRequest }: { pullRequest: UpdatePullRequest }) {
    const ci = CI[pullRequest.ci];
    return (
        <li className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <ExternalLink href={pullRequest.url}>
                #{pullRequest.number} {pullRequest.title}
            </ExternalLink>
            <span className="flex gap-2">
                {pullRequest.security && <Badge tone="danger">Security</Badge>}
                {pullRequest.conflicts && <Badge tone="due">Conflicts</Badge>}
                <Badge tone={ci.tone}>{ci.label}</Badge>
            </span>
        </li>
    );
}

export function PullRequestSection({ pullRequests }: { pullRequests: UpdatePullRequest[] }) {
    return (
        <Section title="Ready to review">
            {pullRequests.length === 0 && <Note>No open update pull requests.</Note>}
            <ul className="divide-y divide-line">
                {pullRequests.map((pullRequest) => (
                    <PullRequestRow key={pullRequest.number} pullRequest={pullRequest} />
                ))}
            </ul>
        </Section>
    );
}
