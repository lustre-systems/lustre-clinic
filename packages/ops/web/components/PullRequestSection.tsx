import type { SavedAdvice } from '../../server/advice/store.ts';
import type { CiState, UpdatePullRequest } from '../../server/dependencies/github.ts';
import { AdviceNote } from './AdviceNote.tsx';
import { AgentControl } from './AgentControl.tsx';
import { Badge, ExternalLink, Note, Section, type Tone } from './ui.tsx';
import { VersionChanges } from './VersionChanges.tsx';

const CI: Record<CiState, { label: string; tone: Tone }> = {
    passing: { label: 'CI passing', tone: 'success' },
    failing: { label: 'CI failing', tone: 'danger' },
    pending: { label: 'CI running', tone: 'accent' },
    none: { label: 'No CI', tone: 'neutral' },
};

interface RowProps {
    pullRequest: UpdatePullRequest;
    advice: SavedAdvice | null;
}

function PullRequestRow({ pullRequest, advice }: RowProps) {
    const ci = CI[pullRequest.ci];
    return (
        <li className="px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <ExternalLink href={pullRequest.url}>
                    #{pullRequest.number} {pullRequest.title}
                </ExternalLink>
                <span className="flex gap-2">
                    {pullRequest.security && <Badge tone="danger">Security</Badge>}
                    {pullRequest.conflicts && <Badge tone="due">Conflicts</Badge>}
                    <Badge tone={ci.tone}>{ci.label}</Badge>
                </span>
            </div>
            <VersionChanges changes={pullRequest.changes} />
            <AdviceNote advice={advice} branch={pullRequest.branch} changes={pullRequest.changes} />
            <AgentControl branch={pullRequest.branch} />
        </li>
    );
}

interface SectionProps {
    pullRequests: UpdatePullRequest[];
    advice: SavedAdvice | null;
}

export function PullRequestSection({ pullRequests, advice }: SectionProps) {
    return (
        <Section title="Ready to review">
            {pullRequests.length === 0 && <Note>No open update pull requests.</Note>}
            <ul className="divide-y divide-line">
                {pullRequests.map((pullRequest) => (
                    <PullRequestRow key={pullRequest.number} pullRequest={pullRequest} advice={advice} />
                ))}
            </ul>
        </Section>
    );
}
