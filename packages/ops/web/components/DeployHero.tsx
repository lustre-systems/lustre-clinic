import type { DeployAction, DeployKind } from '../../server/deploy/kinds.ts';
import type { DeployPlan } from '../deployPlanQuery.ts';
import type { ClinicOverview } from './ClinicCard.tsx';
import { DeployForm } from './DeployForm.tsx';
import { KindPicker } from './KindPicker.tsx';

interface DeployHeroProps {
    plan: DeployPlan;
    clinics: ClinicOverview[];
    kind: DeployKind | null;
    version: string | null;
    onSelect: (kind: DeployKind) => void;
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

export function DeployHero({ plan, clinics, kind, version, onSelect, running }: DeployHeroProps) {
    const { checkout, blockers, options, passwordNeeded } = plan;
    const action: DeployAction | null = checkout.released ? 'retry' : kind;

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
                        <KindPicker options={options} selected={kind} onSelect={onSelect} />
                    )}
                    {blockers.length > 0 && (
                        <ul className="space-y-1 text-due-text">
                            {blockers.map((blocker) => (
                                <li key={blocker}>{blocker}</li>
                            ))}
                        </ul>
                    )}
                    {action && version && (
                        <DeployForm
                            key={`${action} ${version}`}
                            action={action}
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
