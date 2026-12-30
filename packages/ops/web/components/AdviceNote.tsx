import type { SavedAdvice } from '../../server/advice/store.ts';
import { type VersionChange, versionKey } from '../../server/dependencies/versions.ts';
import { Badge, ExternalLink, type Tone } from './ui.tsx';

type Item = SavedAdvice['items'][number];

const VERDICTS: Record<Item['verdict'], { label: string; tone: Tone }> = {
    now: { label: 'Do it now', tone: 'success' },
    later: { label: 'Later', tone: 'due' },
    skip: { label: 'Skip', tone: 'neutral' },
};

function hostOf(url: string): string {
    return URL.canParse(url) ? new URL(url).hostname : url;
}

function isWebPage(url: string): boolean {
    return /^https?:\/\//.test(url);
}

function Points({ title, points }: { title: string; points: string[] }) {
    if (points.length === 0) return null;
    return (
        <>
            <p className="mt-2 font-medium text-xs">{title}</p>
            <ul className="list-disc pl-5">
                {points.map((point) => (
                    <li key={point}>{point}</li>
                ))}
            </ul>
        </>
    );
}

interface AdviceNoteProps {
    advice: SavedAdvice | null;
    branch: string;
    changes: VersionChange[];
}

export function AdviceNote({ advice, branch, changes }: AdviceNoteProps) {
    const item = advice?.items.find((entry) => entry.branch === branch);
    if (!advice || !item) return null;
    const verdict = VERDICTS[item.verdict];
    const outdated = advice.versions[branch] !== versionKey(changes);
    const sources = item.sources.filter(isWebPage);

    return (
        <div className="mt-3 rounded-lg bg-canvas px-3 py-2.5">
            <p className="flex flex-wrap items-center gap-2">
                <Badge tone={verdict.tone}>{verdict.label}</Badge>
                <span className="font-medium">{item.headline}</span>
            </p>
            {outdated && <p className="mt-1 text-due-text text-xs">Written for other versions. Ask again.</p>}
            <Points title="Why" points={item.reasons} />
            <Points title="Check" points={item.checks} />
            <p className="mt-2 text-muted text-xs">
                Effort: {item.effort}. {item.needsApk ? 'Needs a new APK.' : 'No new APK.'}
                {sources.map((source) => (
                    <span key={source}>
                        {' '}
                        <ExternalLink href={source}>{hostOf(source)}</ExternalLink>
                    </span>
                ))}
            </p>
        </div>
    );
}
