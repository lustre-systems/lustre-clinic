import { useQuery } from '@tanstack/react-query';
import { AdviceBar } from '../components/AdviceBar.tsx';
import { AuditSection } from '../components/AuditSection.tsx';
import { OutdatedSection } from '../components/OutdatedSection.tsx';
import { PlansEditor } from '../components/PlansEditor.tsx';
import { UpdateGroups } from '../components/UpdateGroups.tsx';
import { ErrorNote, Note } from '../components/ui.tsx';
import { groupUpdates } from '../components/updateGroups.ts';
import { trpc } from '../trpc.ts';

export function DependenciesPage() {
    const updates = useQuery(trpc.dependencies.updates.queryOptions());
    const adviceState = useQuery(
        trpc.advice.state.queryOptions(undefined, {
            refetchInterval: (query) => (query.state.data?.running ? 3_000 : false),
        }),
    );
    const error = updates.error ?? adviceState.error;
    const state = adviceState.data;
    const groups =
        updates.data && state && groupUpdates(updates.data.pullRequests, updates.data.waiting, state.advice);

    return (
        <>
            <h1 className="mb-4 font-semibold text-2xl">Dependencies</h1>
            {error && <ErrorNote message={error.message} />}
            {state && <AdviceBar state={state} />}
            {!groups && !error && <Note>Reading GitHub…</Note>}
            {groups && <UpdateGroups groups={groups} />}
            {state && <PlansEditor plans={state.plans} />}
            <AuditSection />
            {updates.data && <OutdatedSection dependencies={updates.data.dependencies} />}
        </>
    );
}
