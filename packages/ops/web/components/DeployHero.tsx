import { customRefusal } from '../../server/deploy/customVersion.ts';
import type { Release } from '../../server/deploy/kinds.ts';
import type { DeployPlan } from '../deployPlanQuery.ts';
import { BumpPicker } from './BumpPicker.tsx';
import type { ClinicOverview } from './ClinicCard.tsx';
import { DeployForm } from './DeployForm.tsx';
import { ForceSwitch } from './ForceSwitch.tsx';

interface DeployHeroProps {
    plan: DeployPlan;
    clinics: ClinicOverview[];
    /** Null when the commit is already released, or nothing can ship. */
    release: Release | null;
    version: string | null;
    typed: string;
    onType: (typed: string) => void;
    onBump: (bump: Release['bump']) => void;
    onForce: (force: boolean) => void;
    running: boolean;
}

function ClinicVersions({ clinics, version }: { clinics: ClinicOverview[]; version: string | null }) {
    return (
        <ul className="mt-2 space-y-1 text-muted">
            {clinics.map((clinic) => {
                const current = clinic.serverVersion ?? 'unknown';
                const isCurrent = version === null || current === version;
                return (
                    <li key={clinic.id} className="tabular-nums">
                        {clinic.id}: {isCurrent ? current : `${current} → ${version}`}
                        {clinic.latest?.status === 'offline' && ' (offline)'}
                    </li>
                );
            })}
        </ul>
    );
}

export function DeployHero(props: DeployHeroProps) {
    const { plan, clinics, release, version, typed, onType, onBump, onForce, running } = props;
    const { checkout, blockers, options, apk, passwordNeeded } = plan;

    return (
        // Dark in both themes, like the Updates page.
        <div className="mb-10 animate-rise overflow-hidden rounded-3xl bg-hero ring-1 ring-line [color-scheme:dark]">
            <div className="hero-glow px-6 py-7 text-ink sm:px-8 sm:py-9">
                <h1 className="text-muted">Deploy</h1>
                <p className="mt-1 font-semibold text-5xl tracking-tight">
                    {version ?? 'Not ready'}{' '}
                    {checkout.released && <span className="text-2xl">is already released</span>}
                </p>
                <ClinicVersions clinics={clinics} version={version} />
                <div className="mt-7 space-y-7">
                    {!checkout.released && (
                        <>
                            <BumpPicker
                                options={options}
                                selected={release?.bump ?? null}
                                onSelect={onBump}
                                typed={typed}
                                customRefusal={customRefusal(typed, plan.custom)}
                                customDisabled={!plan.custom.lowest}
                                onType={onType}
                            />
                            <p className="text-muted">
                                {apk
                                    ? 'Goes out as a new APK, because something native changed.'
                                    : 'Goes out over the air. Nobody has to install anything.'}
                            </p>
                        </>
                    )}
                    {release && <ForceSwitch apk={apk} force={release.force} onChange={onForce} />}
                    {blockers.length > 0 && (
                        <ul className="space-y-1 text-due-text">
                            {blockers.map((blocker) => (
                                <li key={blocker}>{blocker}</li>
                            ))}
                        </ul>
                    )}
                    {version && (
                        <DeployForm
                            key={`${JSON.stringify(release)} ${version}`}
                            release={release}
                            version={version}
                            clinics={clinics.map((clinic) => clinic.id)}
                            passwordNeeded={passwordNeeded}
                            disabled={running || blockers.length > 0}
                        />
                    )}
                </div>
            </div>
        </div>
    );
}
