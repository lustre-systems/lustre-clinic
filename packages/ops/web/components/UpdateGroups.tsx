import { useState } from 'react';
import type { AdviceState } from './SortControl.tsx';
import { UpdateHero } from './UpdateHero.tsx';
import { UpdateItem } from './UpdateItem.tsx';
import { Note, Section, type Tone } from './ui.tsx';
import type { Group, UpdateRow } from './updateGroups.ts';

const GROUPS: { group: Group; title: string; tone: Tone }[] = [
    { group: 'safe', title: 'Ship now, nothing breaks', tone: 'success' },
    { group: 'later', title: 'Ship later', tone: 'neutral' },
    { group: 'breaks', title: 'Ship now, something breaks', tone: 'due' },
];

interface UpdateListProps {
    rows: UpdateRow[];
    selected: string[];
    onToggle: (branch: string) => void;
}

function UpdateList({ rows, selected, onToggle }: UpdateListProps) {
    if (rows.length === 0) return <Note>None.</Note>;
    return (
        <ul className="divide-y divide-line">
            {rows.map((row) => (
                <UpdateItem
                    key={row.branch}
                    row={row}
                    selected={selected.includes(row.branch)}
                    onToggle={() => onToggle(row.branch)}
                />
            ))}
        </ul>
    );
}

interface UpdateGroupsProps {
    groups: Record<Group, UpdateRow[]>;
    state: AdviceState;
}

export function UpdateGroups({ groups, state }: UpdateGroupsProps) {
    // Only what was tapped is remembered. The rest follows its group, also after sorting again.
    const [choices, setChoices] = useState<Record<string, boolean>>({});
    const { safe, breaks, later, unsorted } = groups;
    const shipNow = [...safe, ...breaks].map((row) => row.branch);
    const all = [...safe, ...breaks, ...later, ...unsorted].map((row) => row.branch);
    const selected = all.filter((branch) => choices[branch] ?? shipNow.includes(branch));

    function toggle(branch: string): void {
        setChoices({ ...choices, [branch]: !selected.includes(branch) });
    }

    return (
        <>
            <UpdateHero shipNow={shipNow.length} later={later.length} selected={selected} state={state} />
            {unsorted.length > 0 && (
                <Section title="Not sorted yet">
                    <UpdateList rows={unsorted} selected={selected} onToggle={toggle} />
                </Section>
            )}
            {GROUPS.map(({ group, title, tone }) => (
                <Section
                    key={group}
                    title={title}
                    tone={tone}
                    aside={<span className="text-muted tabular-nums">{groups[group].length}</span>}
                >
                    <UpdateList rows={groups[group]} selected={selected} onToggle={toggle} />
                </Section>
            ))}
        </>
    );
}
