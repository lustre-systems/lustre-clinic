import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { trpc } from '../trpc.ts';
import { Button, ErrorNote } from './ui.tsx';

export function PlansEditor({ plans }: { plans: string }) {
    const cache = useQueryClient();
    const [draft, setDraft] = useState<string | null>(null);
    const save = useMutation(
        trpc.advice.savePlans.mutationOptions({
            onSuccess: async () => {
                await cache.invalidateQueries(trpc.advice.state.queryFilter());
                setDraft(null);
            },
        }),
    );
    const text = draft ?? plans;

    return (
        <details className="border-line border-t">
            <summary className="cursor-pointer px-4 py-3 font-medium">Your plans</summary>
            <div className="px-4 pb-4">
                <label htmlFor="plans" className="mb-2 block text-muted text-xs">
                    What you are about to work on. Saved in packages/ops/PLANS.md.
                </label>
                <textarea
                    id="plans"
                    rows={12}
                    value={text}
                    onChange={(event) => setDraft(event.target.value)}
                    className="mb-3 block w-full rounded-lg border border-line bg-surface p-3"
                />
                <Button
                    onClick={() => save.mutate({ plans: text })}
                    disabled={draft === null || save.isPending || text.trim() === ''}
                >
                    {save.isPending ? 'Saving…' : 'Save plans'}
                </Button>
            </div>
            {save.error && <ErrorNote message={save.error.message} />}
        </details>
    );
}
