import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from '../../server/router.ts';
import { ago } from '../format.ts';
import { trpc } from '../trpc.ts';
import { Button, ErrorNote, Note, Section } from './ui.tsx';

type State = inferRouterOutputs<AppRouter>['walkthrough']['state'];
type Recording = NonNullable<State['recording']>;
type Phone = Recording['phones'][number];

const PHONE_NAMES: Record<Phone, string> = { secretary: 'Front desk’s phone', doctor: 'Doctor’s phone' };

function Video({ phone, recording }: { phone: Phone; recording: Recording }) {
    return (
        <figure>
            <figcaption className="mb-2 font-medium">{PHONE_NAMES[phone]}</figcaption>
            <video
                key={recording.at}
                src={`/walkthrough-video/${phone}.mp4?at=${recording.at}`}
                controls
                autoPlay
                loop
                muted
                playsInline
                className="aspect-[1080/2400] w-full rounded-2xl bg-surface2 ring-1 ring-line"
            />
        </figure>
    );
}

function recordingNote({ running, recording, outdated }: State): string {
    if (running) return 'Recording on Waydroid. Takes about a minute.';
    if (!recording) return 'No video yet.';
    const made = `Recorded ${ago(recording.at)} from ${recording.commit}.`;
    return outdated ? `${made} The slides changed since, so record it again.` : made;
}

function Walkthrough({ state, missingFor }: { state: State; missingFor: string | null }) {
    const { recording, error, walkthrough } = state;
    const shown = walkthrough.versions.join(', ');
    return (
        <div className="p-5">
            {missingFor && !walkthrough.isNew && (
                <p className="mb-4 max-w-prose rounded-2xl bg-due-soft px-4 py-3 text-due-text">
                    {missingFor} has no walkthrough, so phones will open without one. This is {shown}’s. Add
                    slides in{' '}
                    <span className="break-all">packages/app/src/screens/settings/data/whatsNew.ts</span>.
                </p>
            )}
            <p role="status" className="text-muted">
                {recordingNote(state)}
            </p>
            {error && <ErrorNote message={error} />}
            {recording && (
                <div className="mt-5 grid max-w-xl grid-cols-2 gap-5">
                    {recording.phones.map((phone) => (
                        <Video key={phone} phone={phone} recording={recording} />
                    ))}
                </div>
            )}
        </div>
    );
}

interface WalkthroughSectionProps {
    next: string;
    released: boolean;
}

export function WalkthroughSection({ next, released }: WalkthroughSectionProps) {
    const cache = useQueryClient();
    const state = useQuery(
        trpc.walkthrough.state.queryOptions(
            { next },
            { refetchInterval: (query) => (query.state.data?.running ? 3_000 : false) },
        ),
    );
    const record = useMutation(
        trpc.walkthrough.record.mutationOptions({
            onSuccess: () => cache.invalidateQueries(trpc.walkthrough.state.queryFilter()),
        }),
    );
    const running = state.data?.running ?? false;
    const error = state.error ?? record.error;
    const button = (
        <Button onClick={() => record.mutate({ next })} disabled={!state.data || running || record.isPending}>
            {running ? 'Recording…' : 'Record video'}
        </Button>
    );

    return (
        <Section title="Walkthrough on the phones" aside={button}>
            {error && <ErrorNote message={error.message} />}
            {state.isPending && <Note>Reading the slides…</Note>}
            {state.data && <Walkthrough state={state.data} missingFor={released ? null : next} />}
        </Section>
    );
}
