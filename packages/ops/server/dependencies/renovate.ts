import { NotFoundError } from '../errors.ts';
import { type VersionChange, versionChange } from './versions.ts';

// Ticking one of these makes Renovate open the pull request.
const OPENS_PR = ['approve', 'unpend', 'unschedule', 'unlimit'];

const CHECKBOX = /^\s*- \[([ x])\] <!-- (\w+)-branch=(\S+) -->(.*)$/;
const SUMMARY = /<summary>(.+?) \(\d+\)<\/summary>/;
const DEPENDENCY = /^\s*- `(\S+) ([^`]+)`(?: → \[Updates: (.+)\])?/;
const PR_ROW = /^\| \[?([^\s\]|]+)\]?.*?`([^`]+)` → `([^`]+)`/;

export interface WaitingUpdate {
    branch: string;
    title: string;
    changes: VersionChange[];
    needsApproval: boolean;
    requested: boolean;
}

export interface Dependency {
    file: string;
    name: string;
    current: string;
    updates: VersionChange[];
}

function backticked(text: string): string[] {
    const matches = text.matchAll(/`([^`]+)`/g);
    return Array.from(matches, (match) => match[1] ?? '');
}

// The list of waiting updates names packages only; their versions are further down, where one package
// can have both a minor and a major target. Each branch takes the targets of its own kind.
function changesFor(names: string[], wantsMajor: boolean, dependencies: Dependency[]): VersionChange[] {
    const changes = new Map<string, VersionChange>();
    for (const { name, updates } of dependencies) {
        if (!names.includes(name)) continue;
        const change = updates.find((update) => (update.bump === 'major') === wantsMajor);
        if (change) changes.set(`${name} ${change.from}`, change);
    }
    return [...changes.values()];
}

export function parseWaitingUpdates(body: string): WaitingUpdate[] {
    const dependencies = parseDependencies(body);
    const updates: WaitingUpdate[] = [];
    for (const line of body.split('\n')) {
        const match = CHECKBOX.exec(line);
        if (!match) continue;
        const [, tick, action = '', branch = '', text = ''] = match;
        if (!OPENS_PR.includes(action)) continue;

        const title = text.replace(/ \(`.*$/, '').replace(/^chore\(deps\): /, '');
        const single = /^update dependency (\S+) to /.exec(title)?.[1];
        const names = single ? [single] : backticked(text);
        const wantsMajor = title.endsWith('(major)') || / to v\d+$/.test(title);
        updates.push({
            branch,
            title,
            changes: changesFor(names, wantsMajor, dependencies),
            needsApproval: action === 'approve',
            requested: tick === 'x',
        });
    }
    return updates;
}

export function parseDependencies(body: string): Dependency[] {
    const found = new Map<string, Dependency>();
    let file = '';
    for (const line of body.split('\n')) {
        const summary = SUMMARY.exec(line);
        if (summary) file = summary[1] ?? '';

        const match = DEPENDENCY.exec(line);
        if (!match || !file) continue;
        const [, name = '', current = '', updates = ''] = match;
        const changes = backticked(updates).map((target) => versionChange(name, current, target));
        found.set(`${file} ${name}`, { file, name, current, updates: changes });
    }
    return [...found.values()];
}

/** Reads the table at the top of a Renovate pull request. */
export function parsePullRequestChanges(body: string): VersionChange[] {
    const changes = new Map<string, VersionChange>();
    for (const line of body.split('\n')) {
        const match = PR_ROW.exec(line);
        if (!match) continue;
        const [, name = '', from = '', to = ''] = match;
        changes.set(`${name} ${from}`, versionChange(name, from, to));
    }
    return [...changes.values()];
}

export function tickBranch(body: string, branch: string): string {
    const lines = body.split('\n');
    const index = lines.findIndex((line) => {
        const match = CHECKBOX.exec(line);
        return match !== null && match[3] === branch && OPENS_PR.includes(match[2] ?? '');
    });
    const line = lines[index];
    if (line === undefined) throw new NotFoundError(`Renovate no longer lists ${branch}. Refresh the page.`);

    lines[index] = line.replace('- [ ]', '- [x]');
    return lines.join('\n');
}
