export interface ChangelogSection {
    /** `Unreleased`, or a version. */
    name: string;
    entries: string[];
}

export function parseChangelog(source: string): ChangelogSection[] {
    const sections: ChangelogSection[] = [];
    for (const line of source.split('\n')) {
        const heading = /^## \[([^\]]+)\]/.exec(line);
        const current = sections.at(-1);
        if (heading?.[1]) {
            sections.push({ name: heading[1], entries: [] });
        } else if (line.startsWith('- ')) {
            current?.entries.push(line.slice(2).trim());
        } else if (line.startsWith('  ') && current?.entries.length) {
            const entry = current.entries.pop();
            current.entries.push(`${entry} ${line.trim()}`);
        }
    }
    return sections;
}

/**
 * What the next deploy brings. A ship that failed while building has already moved the entries under their
 * version, and shipping again keeps them there, so that section counts while its version has no tag.
 */
export function pendingEntries(sections: ChangelogSection[], lastTag: string | null): string[] {
    const entries: string[] = [];
    for (const section of sections) {
        if (section.name === lastTag) break;
        entries.push(...section.entries);
    }
    return entries;
}
