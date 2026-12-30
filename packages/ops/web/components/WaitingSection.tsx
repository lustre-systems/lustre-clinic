import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { WaitingUpdate } from '../../server/dependencies/renovate.ts';
import { trpc } from '../trpc.ts';
import { Badge, Button, ErrorNote, Note, Section } from './ui.tsx';

function WaitingRow({ update }: { update: WaitingUpdate }) {
    const cache = useQueryClient();
    const request = useMutation(
        trpc.dependencies.requestUpdate.mutationOptions({
            onSuccess: () => cache.invalidateQueries(trpc.dependencies.updates.queryFilter()),
        }),
    );
    const label = update.requested ? 'Requested' : 'Open a PR';

    return (
        <li>
            <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0 flex-1 basis-80">
                    <p className="flex flex-wrap items-center gap-2 font-medium">
                        {update.title}
                        {update.major && <Badge tone="due">Major</Badge>}
                        {!update.needsApproval && <Badge>Too new, waiting</Badge>}
                    </p>
                    <p className="mt-1 break-words text-muted text-xs">{update.packages.join(', ')}</p>
                </div>
                <Button
                    onClick={() => request.mutate({ branch: update.branch })}
                    disabled={update.requested || request.isPending}
                >
                    {request.isPending ? 'Requesting…' : label}
                </Button>
            </div>
            {request.error && <ErrorNote message={request.error.message} />}
        </li>
    );
}

export function WaitingSection({ waiting }: { waiting: WaitingUpdate[] }) {
    return (
        <Section title="Waiting for you">
            {waiting.length === 0 && <Note>Nothing is waiting.</Note>}
            <ul className="divide-y divide-line">
                {waiting.map((update) => (
                    <WaitingRow key={update.branch} update={update} />
                ))}
            </ul>
        </Section>
    );
}
