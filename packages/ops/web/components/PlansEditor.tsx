import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { trpc } from '../trpc.ts';
import { Button, ErrorNote, Section } from './ui.tsx';

function PlanList({ plans }: { plans: string }) {
    const lines = plans.split('\n').filter((line) => line.trim() !== '');
    return (
        <ul className="list-disc space-y-2 py-5 pr-5 pl-9 marker:text-brand">
            {lines.map((line) => (
                <li key={line}>{line}</li>
            ))}
        </ul>
    );
}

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

    if (draft === null) {
        return (
            <Section title="Your plans" aside={<Button onClick={() => setDraft(plans.trim())}>Edit</Button>}>
                <PlanList plans={plans} />
            </Section>
        );
    }

    return (
        <Section title="Your plans">
            <div className="p-5">
                <label htmlFor="plans" className="mb-2 block text-muted">
                    One plan per line
                </label>
                <textarea
                    id="plans"
                    rows={10}
                    value={draft}
                    disabled={save.isPending}
                    onChange={(event) => setDraft(event.target.value)}
                    className="mb-3 block w-full rounded-2xl bg-surface2 p-4"
                />
                <div className="flex gap-2">
                    <Button
                        onClick={() => save.mutate({ plans: draft })}
                        disabled={save.isPending || draft.trim() === ''}
                    >
                        {save.isPending ? 'Saving…' : 'Save'}
                    </Button>
                    <Button onClick={() => setDraft(null)} disabled={save.isPending}>
                        Cancel
                    </Button>
                </div>
            </div>
            {save.error && <ErrorNote message={save.error.message} />}
        </Section>
    );
}
