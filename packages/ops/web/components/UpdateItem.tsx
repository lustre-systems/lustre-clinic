import type { AdviceItem } from '../../server/advice/match.ts';
import { OpenPullRequest } from './OpenPullRequest.tsx';
import { Badge, ExternalLink } from './ui.tsx';
import type { UpdateRow } from './updateGroups.ts';
import { mainChange, VersionArrow, VersionChanges } from './VersionChanges.tsx';

function isWebPage(url: string): boolean {
    return URL.canParse(url) && /^https?:\/\//.test(url);
}

function Reasons({ item }: { item: AdviceItem }) {
    const sources = item.sources.filter(isWebPage);
    return (
        <>
            <ul className="mt-3 list-disc pl-5">
                {item.details.map((detail) => (
                    <li key={detail}>{detail}</li>
                ))}
            </ul>
            <p className="mt-2 flex flex-wrap gap-x-3 text-xs">
                {sources.map((source) => (
                    <ExternalLink key={source} href={source}>
                        {new URL(source).hostname}
                    </ExternalLink>
                ))}
            </p>
        </>
    );
}

interface UpdateItemProps {
    row: UpdateRow;
    selected: boolean;
    onToggle: () => void;
}

export function UpdateItem({ row, selected, onToggle }: UpdateItemProps) {
    const { item, pullRequest, waiting, changes } = row;
    const main = mainChange(changes);
    const others = changes.length - 1;

    return (
        <li className="flex gap-4 px-5 py-5">
            <input
                type="checkbox"
                checked={selected}
                onChange={onToggle}
                aria-label={`Include ${main?.name ?? row.title} in the batch`}
                className="mt-0.5 size-5 shrink-0 cursor-pointer"
            />
            <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="break-all font-semibold text-base">{main?.name ?? row.title}</span>
                    {main && <VersionArrow change={main} />}
                    {others > 0 && <span className="text-muted text-xs">+{others} more</span>}
                    {item?.needsApk && <Badge>New APK</Badge>}
                    {pullRequest?.security && <Badge tone="danger">Security</Badge>}
                    {pullRequest?.ci === 'failing' && <Badge tone="danger">CI failing</Badge>}
                </p>
                {item && <p className="mt-1.5 text-ink2">{item.line}</p>}
                <details className="mt-3">
                    <summary>Details</summary>
                    <VersionChanges changes={changes} />
                    {item && <Reasons item={item} />}
                    {pullRequest && (
                        <p className="mt-3">
                            <ExternalLink href={pullRequest.url}>
                                Pull request #{pullRequest.number}
                            </ExternalLink>
                        </p>
                    )}
                    {waiting && <OpenPullRequest update={waiting} />}
                </details>
            </div>
        </li>
    );
}
