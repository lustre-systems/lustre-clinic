import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { SavedAdvice } from '../../server/advice/store.ts';
import type { WaitingUpdate } from '../../server/dependencies/renovate.ts';
import { trpc } from '../trpc.ts';
import { AdviceNote } from './AdviceNote.tsx';
import { AgentControl } from './AgentControl.tsx';
import { Badge, Button, ErrorNote, Note, Section } from './ui.tsx';
import { VersionChanges } from './VersionChanges.tsx';

function WaitingRow({ update, advice }: { update: WaitingUpdate; advice: SavedAdvice | null }) {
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
                        {!update.needsApproval && <Badge>Too new, waiting</Badge>}
                    </p>
                    <VersionChanges changes={update.changes} />
                </div>
                <Button
                    onClick={() => request.mutate({ branch: update.branch })}
                    disabled={update.requested || request.isPending}
                >
                    {request.isPending ? 'Requesting…' : label}
                </Button>
            </div>
            <div className="px-4 pb-3">
                <AdviceNote advice={advice} branch={update.branch} changes={update.changes} />
                <AgentControl branch={update.branch} />
            </div>
            {request.error && <ErrorNote message={request.error.message} />}
        </li>
    );
}

// Claude lists what to do first at the top. Updates it has not seen go last.
function inAdvisedOrder(waiting: WaitingUpdate[], advice: SavedAdvice | null): WaitingUpdate[] {
    const branches = advice?.items.map((item) => item.branch) ?? [];
    const rank = (update: WaitingUpdate) => {
        const index = branches.indexOf(update.branch);
        return index === -1 ? branches.length : index;
    };
    return waiting.toSorted((a, b) => rank(a) - rank(b));
}

export function WaitingSection({
    waiting,
    advice,
}: {
    waiting: WaitingUpdate[];
    advice: SavedAdvice | null;
}) {
    return (
        <Section title="Waiting for you">
            {waiting.length === 0 && <Note>Nothing is waiting.</Note>}
            <ul className="divide-y divide-line">
                {inAdvisedOrder(waiting, advice).map((update) => (
                    <WaitingRow key={update.branch} update={update} advice={advice} />
                ))}
            </ul>
        </Section>
    );
}
