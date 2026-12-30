import { useQuery } from '@tanstack/react-query';
import { PlansEditor } from '../components/PlansEditor.tsx';
import { UpdateGroups } from '../components/UpdateGroups.tsx';
import { ErrorNote, Note } from '../components/ui.tsx';
import { groupUpdates } from '../components/updateGroups.ts';
import { trpc } from '../trpc.ts';
import { updatesQuery } from '../updatesQuery.ts';

export function DependenciesPage() {
    const adviceState = useQuery(
        trpc.advice.state.queryOptions(undefined, {
            refetchInterval: (query) => (query.state.data?.running ? 3_000 : false),
        }),
    );
    const sortedAt = adviceState.data?.advice?.at ?? null;
    const updates = useQuery({ ...updatesQuery(sortedAt), enabled: adviceState.data !== undefined });
    const error = updates.error ?? adviceState.error;
    const state = adviceState.data;
    const groups =
        updates.data && state && groupUpdates(updates.data.pullRequests, updates.data.waiting, state.advice);

    return (
        <>
            {error && <ErrorNote message={error.message} />}
            {!groups && !error && <Note>Reading GitHub…</Note>}
            {groups && state && <UpdateGroups groups={groups} state={state} />}
            {state && <PlansEditor plans={state.plans} />}
        </>
    );
}
