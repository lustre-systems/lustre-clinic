import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from '../../server/router.ts';
import { ago, exactTime } from '../format.ts';
import { trpc } from '../trpc.ts';
import { CheckHistory } from './CheckHistory.tsx';
import { clinicFacts, type Fact } from './clinicFacts.ts';
import { Badge, Button, ErrorNote, type Tone } from './ui.tsx';

type ClinicList = inferRouterOutputs<AppRouter>['clinics']['list'];
export type ClinicOverview = ClinicList['clinics'][number];
type Status = NonNullable<ClinicOverview['latest']>['status'];

const STATUS: Record<Status, { label: string; tone: Tone }> = {
    online: { label: 'Online', tone: 'success' },
    unhealthy: { label: 'Database down', tone: 'danger' },
    offline: { label: 'Offline', tone: 'danger' },
};
const UNCHECKED = { label: 'Not checked yet', tone: 'neutral' as const };

function FactItem({ fact }: { fact: Fact }) {
    return (
        <div>
            <dt className="text-muted text-xs">{fact.label}</dt>
            <dd className="mt-1 flex flex-wrap items-center gap-2 font-medium">
                <span className="break-all">{fact.value}</span>
                {fact.badge && <Badge tone={fact.badge.tone}>{fact.badge.label}</Badge>}
            </dd>
        </div>
    );
}

export function ClinicCard({
    clinic,
    newestRelease,
}: {
    clinic: ClinicOverview;
    newestRelease: string | null;
}) {
    const cache = useQueryClient();
    const readDetails = useMutation(
        trpc.clinics.readDetails.mutationOptions({
            onSuccess: () => cache.invalidateQueries(trpc.clinics.list.queryFilter()),
        }),
    );
    const { latest, details } = clinic;
    const status = latest ? STATUS[latest.status] : UNCHECKED;
    const facts = clinicFacts(clinic, newestRelease);

    return (
        <article className="mb-6 overflow-hidden rounded-xl border border-line bg-surface">
            <header className="flex flex-wrap items-center gap-3 border-line border-b px-5 py-4">
                <h2 className="font-semibold text-lg">{clinic.id}</h2>
                <Badge tone={status.tone}>{status.label}</Badge>
                {latest && (
                    <span className="text-muted" title={exactTime(latest.checkedAt)}>
                        Checked {ago(latest.checkedAt)}
                    </span>
                )}
            </header>

            <dl className="grid grid-cols-1 gap-x-6 gap-y-5 px-5 py-5 sm:grid-cols-2 lg:grid-cols-3">
                {facts.map((fact) => (
                    <FactItem key={fact.label} fact={fact} />
                ))}
            </dl>

            <CheckHistory checks={clinic.recent} />

            <footer className="flex flex-wrap items-center gap-3 border-line border-t px-5 py-3">
                <Button
                    onClick={() => readDetails.mutate({ id: clinic.id })}
                    disabled={readDetails.isPending}
                >
                    {readDetails.isPending ? 'Reading…' : 'Read backup, license and disk'}
                </Button>
                <p className="text-muted text-xs">
                    {details ? `Last read ${ago(details.readAt)}. ` : ''}
                    Uses SSH, so it posts a login alert to Discord.
                </p>
            </footer>
            {readDetails.error && <ErrorNote message={readDetails.error.message} />}
        </article>
    );
}
