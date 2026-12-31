import type { ChangelogGroup } from '../../server/deploy/changelog.ts';
import { Note, Section } from './ui.tsx';

function Group({ title, entries }: ChangelogGroup) {
    return (
        <div>
            {title && <h3 className="mb-2 font-medium">{title}</h3>}
            <ul className="list-disc space-y-2 pl-4 marker:text-brand">
                {entries.map((entry) => (
                    <li key={entry} className="max-w-prose">
                        {entry}
                    </li>
                ))}
            </ul>
        </div>
    );
}

export function ChangelogSection({ title, changes }: { title: string; changes: ChangelogGroup[] }) {
    return (
        <Section title={title}>
            {changes.length === 0 && <Note>Nothing in CHANGELOG.md.</Note>}
            {changes.length > 0 && (
                <div className="space-y-6 p-5">
                    {changes.map((group) => (
                        <Group key={group.title} {...group} />
                    ))}
                </div>
            )}
        </Section>
    );
}
