import type { Bump, VersionChange } from '../../server/dependencies/versions.ts';
import { Badge, type Tone } from './ui.tsx';

const SHOW_ALL_UP_TO = 6;
const SHOWN_OF_MANY = 4;
// The packages that decide a grouped update, listed first.
const DECIDING = ['expo', 'react-native', 'react'];
const TONES: Record<Bump, Tone> = { major: 'danger', minor: 'accent', patch: 'success', other: 'neutral' };
const ORDER: Bump[] = ['major', 'minor', 'patch', 'other'];

export function VersionArrow({ change }: { change: VersionChange }) {
    const unstableMinor = change.canBreak && change.bump === 'minor';
    return (
        <span className="inline-flex flex-wrap items-center gap-2">
            <span className="tabular-nums">
                {change.from} → {change.to}
            </span>
            <Badge tone={unstableMinor ? 'due' : TONES[change.bump]}>
                {unstableMinor ? 'minor, 0.x can break' : change.bump}
            </Badge>
        </span>
    );
}

function countByBump(changes: VersionChange[]): string {
    const parts: string[] = [];
    for (const bump of ORDER) {
        const count = changes.filter((change) => change.bump === bump).length;
        if (count > 0) parts.push(`${count} ${bump}`);
    }
    return parts.join(', ');
}

function byImportance(a: VersionChange, b: VersionChange): number {
    const rank = (change: VersionChange) => {
        const index = DECIDING.indexOf(change.name);
        return index === -1 ? DECIDING.length : index;
    };
    return rank(a) - rank(b) || Number(b.canBreak) - Number(a.canBreak);
}

function ChangeList({ changes }: { changes: VersionChange[] }) {
    return (
        <ul className="mt-2 space-y-1.5">
            {changes.map((change) => (
                <li key={`${change.name} ${change.from}`} className="flex flex-wrap gap-x-3 gap-y-0.5">
                    <span className="break-all font-medium">{change.name}</span>
                    <VersionArrow change={change} />
                </li>
            ))}
        </ul>
    );
}

export function mainChange(changes: VersionChange[]): VersionChange | undefined {
    return changes.toSorted(byImportance)[0];
}

export function VersionChanges({ changes }: { changes: VersionChange[] }) {
    if (changes.length === 0) return <p className="mt-2 text-muted text-xs">Renovate lists no versions.</p>;
    const sorted = changes.toSorted(byImportance);
    const shown = sorted.length > SHOW_ALL_UP_TO ? sorted.slice(0, SHOWN_OF_MANY) : sorted;
    const rest = sorted.slice(shown.length);

    return (
        <>
            <ChangeList changes={shown} />
            {rest.length > 0 && (
                <details className="mt-2">
                    <summary className="cursor-pointer text-muted">
                        {rest.length} more: {countByBump(rest)}
                    </summary>
                    <ChangeList changes={rest} />
                </details>
            )}
        </>
    );
}
