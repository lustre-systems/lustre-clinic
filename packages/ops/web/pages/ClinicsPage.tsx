import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import logo from '../brand/lustre-clinics-colour.svg';
import logoReverse from '../brand/lustre-clinics-reverse.svg';
import { ClinicCard } from '../components/ClinicCard.tsx';
import { Button, ErrorNote, Note } from '../components/ui.tsx';
import { Wordmark } from '../components/Wordmark.tsx';
import { trpc } from '../trpc.ts';

export function ClinicsPage() {
    const cache = useQueryClient();
    const list = useQuery(trpc.clinics.list.queryOptions(undefined, { refetchInterval: 30_000 }));
    const checkAll = useMutation(
        trpc.clinics.checkAll.mutationOptions({
            onSuccess: () => cache.invalidateQueries(trpc.clinics.list.queryFilter()),
        }),
    );
    const error = list.error ?? checkAll.error;

    return (
        <>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <h1>
                    <Wordmark name="Lustre Clinics" light={logo} dark={logoReverse} />
                </h1>
                <Button onClick={() => checkAll.mutate()} disabled={checkAll.isPending}>
                    {checkAll.isPending ? 'Checking…' : 'Check now'}
                </Button>
            </div>
            {error && <ErrorNote message={error.message} />}
            {list.isPending && <Note>Loading clinics…</Note>}
            {list.data?.clinics.map((clinic) => (
                <ClinicCard key={clinic.id} clinic={clinic} latestRelease={list.data.latestRelease} />
            ))}
        </>
    );
}
