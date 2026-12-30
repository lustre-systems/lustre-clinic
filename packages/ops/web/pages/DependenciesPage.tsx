import { useQuery } from '@tanstack/react-query';
import { AdviceSection } from '../components/AdviceSection.tsx';
import { AuditSection } from '../components/AuditSection.tsx';
import { OutdatedSection } from '../components/OutdatedSection.tsx';
import { PullRequestSection } from '../components/PullRequestSection.tsx';
import { Button, ErrorNote, ExternalLink, Note } from '../components/ui.tsx';
import { WaitingSection } from '../components/WaitingSection.tsx';
import { ago } from '../format.ts';
import { trpc } from '../trpc.ts';

export function DependenciesPage() {
    const updates = useQuery(trpc.dependencies.updates.queryOptions());
    const adviceState = useQuery(
        trpc.advice.state.queryOptions(undefined, {
            refetchInterval: (query) => (query.state.data?.running ? 3_000 : false),
        }),
    );
    const { data } = updates;
    const advice = adviceState.data?.advice ?? null;

    return (
        <>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="font-semibold text-2xl">Dependencies</h1>
                    {data && (
                        <p className="mt-1 text-muted">
                            From <ExternalLink href={data.issueUrl}>Renovate’s issue</ExternalLink>, updated{' '}
                            {ago(Date.parse(data.updatedAt))}
                        </p>
                    )}
                </div>
                <Button onClick={() => updates.refetch()} disabled={updates.isFetching}>
                    {updates.isFetching ? 'Refreshing…' : 'Refresh'}
                </Button>
            </div>
            {updates.error && <ErrorNote message={updates.error.message} />}
            {updates.isPending && <Note>Reading GitHub…</Note>}
            {adviceState.error && <ErrorNote message={adviceState.error.message} />}
            {adviceState.data && <AdviceSection state={adviceState.data} />}
            {data && <PullRequestSection pullRequests={data.pullRequests} advice={advice} />}
            {data && <WaitingSection waiting={data.waiting} advice={advice} />}
            <AuditSection />
            {data && <OutdatedSection dependencies={data.dependencies} />}
        </>
    );
}
