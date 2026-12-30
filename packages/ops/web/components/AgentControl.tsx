import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { trpc } from '../trpc.ts';
import { Button, ErrorNote, ExternalLink } from './ui.tsx';

export function AgentControl({ branch }: { branch: string }) {
    const cache = useQueryClient();
    const threads = useQuery(trpc.upgrades.threads.queryOptions(undefined, { refetchInterval: 15_000 }));
    const start = useMutation(
        trpc.upgrades.start.mutationOptions({
            onSuccess: () => cache.invalidateQueries(trpc.upgrades.threads.queryFilter()),
        }),
    );
    const thread = threads.data?.[branch];
    const error = start.error ?? threads.error;

    return (
        <div className="mt-3">
            <div className="flex flex-wrap items-center gap-3">
                <Button
                    onClick={() => start.mutate({ branch })}
                    disabled={start.isPending || thread?.status === 'running'}
                >
                    {start.isPending
                        ? 'Starting…'
                        : thread
                          ? 'Start another agent'
                          : 'Have an agent upgrade and test it'}
                </Button>
                {thread && (
                    <span className="text-muted">
                        <ExternalLink href={thread.link}>Open the agent’s thread</ExternalLink> (
                        {thread.status})
                    </span>
                )}
            </div>
            {error && <ErrorNote message={error.message} />}
        </div>
    );
}
