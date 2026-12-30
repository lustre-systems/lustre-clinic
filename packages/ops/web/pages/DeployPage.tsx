import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { customRefusal } from '../../server/deploy/customVersion.ts';
import type { Release } from '../../server/deploy/kinds.ts';
import { ChangelogSection } from '../components/ChangelogSection.tsx';
import { DeployHero } from '../components/DeployHero.tsx';
import { DeployProgress } from '../components/DeployProgress.tsx';
import { ErrorNote, Note } from '../components/ui.tsx';
import { WalkthroughSection } from '../components/WalkthroughSection.tsx';
import { deployPlanQuery } from '../deployPlanQuery.ts';
import { trpc } from '../trpc.ts';

export function DeployPage() {
    const [picked, setPicked] = useState<Release['bump'] | null>(null);
    const [typed, setTyped] = useState('');
    const [force, setForce] = useState(false);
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
    // An APK is a bigger step for the clinic, so it starts on a minor, like `bun ship --apk`.
    const wanted = picked ?? (plan.data?.apk ? 'minor' : 'patch');
    const option = possible.find((entry) => entry.bump === wanted) ?? possible[0];
    const isCustom = picked === 'custom' && Boolean(plan.data?.custom.lowest);
    const bump = isCustom ? 'custom' : option?.bump;
    const release: Release | null = plan.data && bump ? { bump, apk: plan.data.apk, force } : null;
    const customVersion = plan.data && !customRefusal(typed, plan.data.custom) ? typed : null;
    const nextVersion = isCustom ? customVersion : (option?.version ?? null);
    const checkout = plan.data?.checkout;
    const version = checkout?.released ? checkout.lastRelease : nextVersion;

    return (
        <>
            {error && <ErrorNote message={error.message} />}
            {!plan.data && !error && <Note>Working out the next version…</Note>}
            {plan.data && clinics.data && (
                <DeployHero
                    plan={plan.data}
                    clinics={clinics.data.clinics}
                    release={release}
                    version={version}
                    typed={typed}
                    onType={setTyped}
                    onBump={setPicked}
                    onForce={setForce}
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
