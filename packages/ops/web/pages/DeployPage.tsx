import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { DeployKind } from '../../server/deploy/kinds.ts';
import { ChangelogSection } from '../components/ChangelogSection.tsx';
import { DeployHero } from '../components/DeployHero.tsx';
import { DeployProgress } from '../components/DeployProgress.tsx';
import { ErrorNote, Note } from '../components/ui.tsx';
import { WalkthroughSection } from '../components/WalkthroughSection.tsx';
import { deployPlanQuery } from '../deployPlanQuery.ts';
import { trpc } from '../trpc.ts';

export function DeployPage() {
    const [picked, setPicked] = useState<DeployKind | null>(null);
    const current = useQuery(
        trpc.deploy.current.queryOptions(undefined, {
            refetchInterval: (query) => (query.state.data?.status === 'running' ? 2_000 : 30_000),
        }),
    );
    const run = current.data ?? null;
    const plan = useQuery({ ...deployPlanQuery(run), enabled: current.isSuccess });
    const clinics = useQuery(trpc.clinics.list.queryOptions(undefined, { refetchInterval: 30_000 }));

    const error = plan.error ?? current.error ?? clinics.error;
    const possible = plan.data?.options.filter((option) => option.version !== null) ?? [];
    const option = possible.find((entry) => entry.kind === picked) ?? possible[0];
    const checkout = plan.data?.checkout;
    const version = checkout?.released ? checkout.lastRelease : (option?.version ?? null);

    return (
        <>
            {error && <ErrorNote message={error.message} />}
            {!plan.data && !error && <Note>Working out the next version…</Note>}
            {plan.data && clinics.data && (
                <DeployHero
                    plan={plan.data}
                    clinics={clinics.data.clinics}
                    kind={option?.kind ?? null}
                    version={version}
                    onSelect={setPicked}
                    running={run?.status === 'running'}
                />
            )}
            {run && <DeployProgress run={run} />}
            {plan.data && (
                <ChangelogSection
                    title={version ? `New in ${version}` : 'New since the last release'}
                    entries={plan.data.entries}
                />
            )}
            {version && <WalkthroughSection next={version} released={checkout?.released ?? false} />}
        </>
    );
}
