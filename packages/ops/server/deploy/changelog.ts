export interface ChangelogGroup {
    /** Null for entries above the first subheading. */
    title: string | null;
    entries: string[];
}

export interface ChangelogSection {
    /** `Unreleased`, or a version. */
    name: string;
    groups: ChangelogGroup[];
}

export function parseChangelog(source: string): ChangelogSection[] {
    const sections: ChangelogSection[] = [];
    for (const line of source.split('\n')) {
        const heading = /^## \[([^\]]+)\]/.exec(line);
        const subheading = /^### (.+)/.exec(line);
        const section = sections.at(-1);
        const current = section?.groups.at(-1);
        if (heading?.[1]) {
            sections.push({ name: heading[1], groups: [{ title: null, entries: [] }] });
        } else if (subheading?.[1]) {
            section?.groups.push({ title: subheading[1], entries: [] });
        } else if (line.startsWith('- ')) {
            current?.entries.push(line.slice(2).trim());
        } else if (line.startsWith('  ') && current?.entries.length) {
            const entry = current.entries.pop();
            current.entries.push(`${entry} ${line.trim()}`);
        }
    }
    return sections;
}

/** The groups with something in them. */
export function filledGroups(section: ChangelogSection): ChangelogGroup[] {
    return section.groups.filter((group) => group.entries.length > 0);
}

/**
 * What the next deploy brings. A ship that failed while building has already moved the entries under their
 * version, and shipping again keeps them there, so that section counts while its version has no tag.
 */
export function pendingSections(sections: ChangelogSection[], lastTag: string | null): ChangelogSection[] {
    const released = sections.findIndex((section) => section.name === lastTag);
    const pending = released === -1 ? sections : sections.slice(0, released);
    return pending.filter((section) => filledGroups(section).length > 0);
}

/** The only version that can ship when every pending entry is already under one, or null for any. */
export function cutVersion(pending: ChangelogSection[]): string | null {
    const [newest] = pending;
    return newest && newest.name !== 'Unreleased' ? newest.name : null;
}
