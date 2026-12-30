import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from '../../server/router.ts';
import { ago } from '../format.ts';
import { trpc } from '../trpc.ts';
import { PlansEditor } from './PlansEditor.tsx';
import { Button, ErrorNote, Section } from './ui.tsx';

type AdviceState = inferRouterOutputs<AppRouter>['advice']['state'];

export function AdviceSection({ state }: { state: AdviceState }) {
    const cache = useQueryClient();
    const start = useMutation(
        trpc.advice.start.mutationOptions({
            onSuccess: () => cache.invalidateQueries(trpc.advice.state.queryFilter()),
        }),
    );
    const { advice, running } = state;
    const error = start.error?.message ?? state.error;
    const plansChanged = advice !== null && advice.plans.trim() !== state.plans.trim();

    const button = (
        <Button onClick={() => start.mutate()} disabled={running || start.isPending}>
            {running ? 'Claude is reading…' : advice ? 'Ask again' : 'Ask Claude'}
        </Button>
    );

    return (
        <Section title="What should I update?" aside={button}>
            {error && <ErrorNote message={error} />}
            <div className="px-4 py-3">
                <p role="status">
                    {running && 'Reading release notes against your plans. This takes a few minutes.'}
                    {!running && advice?.summary}
                    {!running &&
                        !advice &&
                        'Claude reads the release notes and weighs them against your plans.'}
                </p>
                {advice && (
                    <p className="mt-1 text-muted text-xs">
                        Asked {ago(advice.at)}.
                        {plansChanged && ' Your plans have changed since, so ask again.'}
                    </p>
                )}
            </div>
            <PlansEditor plans={state.plans} />
        </Section>
    );
}
