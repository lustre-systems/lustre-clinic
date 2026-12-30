import { Note, Section } from './ui.tsx';

export function ChangelogSection({ title, entries }: { title: string; entries: string[] }) {
    return (
        <Section title={title}>
            {entries.length === 0 && <Note>Nothing in CHANGELOG.md.</Note>}
            {entries.length > 0 && (
                <ul className="list-disc space-y-3 py-5 pr-5 pl-9 marker:text-brand">
                    {entries.map((entry) => (
                        <li key={entry} className="max-w-prose">
                            {entry}
                        </li>
                    ))}
                </ul>
            )}
        </Section>
    );
}
