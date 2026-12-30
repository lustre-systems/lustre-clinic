import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from '../../server/router.ts';
import { ago } from '../format.ts';
import { trpc } from '../trpc.ts';
import { Button, ErrorNote } from './ui.tsx';

type AdviceState = inferRouterOutputs<AppRouter>['advice']['state'];

function statusText({ running, advice, plans }: AdviceState): string {
    if (running) return 'Claude is reading release notes. Takes 1 to 2 minutes.';
    if (!advice) return 'Not sorted yet.';
    if (advice.plans.trim() !== plans.trim()) return 'Your plans changed. Sort again.';
    return `Sorted ${ago(advice.at)}`;
}

export function AdviceBar({ state }: { state: AdviceState }) {
    const cache = useQueryClient();
    const start = useMutation(
        trpc.advice.start.mutationOptions({
            onSuccess: () => cache.invalidateQueries(trpc.advice.state.queryFilter()),
        }),
    );
    const error = start.error?.message ?? state.error;

    return (
        <div className="mb-6">
            <div className="flex flex-wrap items-center gap-3">
                <Button onClick={() => start.mutate()} disabled={state.running || start.isPending}>
                    {state.running ? 'Sorting…' : 'Sort updates'}
                </Button>
                <p role="status" className="text-muted">
                    {statusText(state)}
                </p>
            </div>
            {error && <ErrorNote message={error} />}
        </div>
    );
}
