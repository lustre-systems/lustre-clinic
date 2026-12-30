import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { trpc } from '../trpc.ts';
import { Button, ErrorNote, ExternalLink } from './ui.tsx';

export function BatchControl({ branches }: { branches: string[] }) {
    const cache = useQueryClient();
    const current = useQuery(trpc.upgrades.current.queryOptions(undefined, { refetchInterval: 15_000 }));
    const start = useMutation(
        trpc.upgrades.start.mutationOptions({
            onSuccess: () => cache.invalidateQueries(trpc.upgrades.current.queryFilter()),
        }),
    );
    const thread = current.data;
    const running = thread?.status === 'running';
    const error = start.error ?? current.error;
    const count = branches.length === 1 ? '1 update' : `${branches.length} updates`;

    return (
        <>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <Button
                    variant="brand"
                    onClick={() => start.mutate({ branches })}
                    disabled={branches.length === 0 || running || start.isPending}
                >
                    {start.isPending ? 'Starting…' : `Upgrade and test ${count}`}
                </Button>
                {thread && (
                    <span className="text-muted">
                        <ExternalLink href={thread.link}>Open the agent’s thread</ExternalLink> (
                        {thread.status})
                    </span>
                )}
            </div>
            {error && <ErrorNote message={error.message} />}
        </>
    );
}
