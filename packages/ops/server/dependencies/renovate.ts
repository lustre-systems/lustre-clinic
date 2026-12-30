import { NotFoundError } from '../errors.ts';

// Ticking one of these makes Renovate open the pull request.
const OPENS_PR = ['approve', 'unpend', 'unschedule', 'unlimit'];

const CHECKBOX = /^\s*- \[([ x])\] <!-- (\w+)-branch=(\S+) -->(.*)$/;
const SUMMARY = /<summary>(.+?) \(\d+\)<\/summary>/;
const DEPENDENCY = /^\s*- `(\S+) ([^`]+)`(?: → \[Updates: (.+)\])?/;

export interface WaitingUpdate {
    branch: string;
    title: string;
    packages: string[];
    major: boolean;
    needsApproval: boolean;
    requested: boolean;
}

export interface Dependency {
    file: string;
    name: string;
    current: string;
    updates: string[];
}

function backticked(text: string): string[] {
    const matches = text.matchAll(/`([^`]+)`/g);
    return Array.from(matches, (match) => match[1] ?? '');
}

export function parseWaitingUpdates(body: string): WaitingUpdate[] {
    const updates: WaitingUpdate[] = [];
    for (const line of body.split('\n')) {
        const match = CHECKBOX.exec(line);
        if (!match) continue;
        const [, tick, action = '', branch = '', text = ''] = match;
        if (!OPENS_PR.includes(action)) continue;

        const title = text.replace(/ \(`.*$/, '').replace(/^chore\(deps\): /, '');
        const packages = backticked(text);
        updates.push({
            branch,
            title,
            packages,
            major: title.endsWith('(major)') || / to v\d+$/.test(title),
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
        found.set(`${file} ${name}`, { file, name, current, updates: backticked(updates) });
    }
    return [...found.values()];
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
