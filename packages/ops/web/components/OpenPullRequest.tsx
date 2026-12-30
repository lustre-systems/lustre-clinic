import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { WaitingUpdate } from '../../server/dependencies/renovate.ts';
import { trpc } from '../trpc.ts';
import { Button, ErrorNote } from './ui.tsx';

export function OpenPullRequest({ update }: { update: WaitingUpdate }) {
    const cache = useQueryClient();
    const request = useMutation(
        trpc.dependencies.requestUpdate.mutationOptions({
            onSuccess: () => cache.invalidateQueries(trpc.dependencies.updates.queryFilter()),
        }),
    );
    const label = update.requested ? 'Renovate PR requested' : 'Open a Renovate PR';

    return (
        <div className="mt-3">
            <Button
                onClick={() => request.mutate({ branch: update.branch })}
                disabled={update.requested || request.isPending}
            >
                {request.isPending ? 'Requesting…' : label}
            </Button>
            {request.error && <ErrorNote message={request.error.message} />}
        </div>
    );
}
