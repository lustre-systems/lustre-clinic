import { BatchControl } from './BatchControl.tsx';
import { type AdviceState, SortControl } from './SortControl.tsx';

interface UpdateHeroProps {
    shipNow: number;
    later: number;
    selected: string[];
    state: AdviceState;
}

export function UpdateHero({ shipNow, later, selected, state }: UpdateHeroProps) {
    return (
        // Dark in both themes: the color scheme set here gives everything inside its dark colors.
        <div className="mb-10 animate-rise overflow-hidden rounded-3xl bg-hero ring-1 ring-line [color-scheme:dark]">
            <div className="hero-glow px-6 py-7 text-ink sm:px-8 sm:py-9">
                <h1 className="text-muted">Updates</h1>
                <p className="mt-1 font-semibold text-5xl tracking-tight">
                    {shipNow} <span className="text-2xl">to ship now</span>
                </p>
                <p className="mt-2 text-muted">{later} can wait</p>
                <div className="mt-7 space-y-3">
                    <BatchControl branches={selected} />
                    <SortControl state={state} />
                </div>
            </div>
        </div>
    );
}
