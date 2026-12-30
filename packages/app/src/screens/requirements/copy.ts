import { type CopyVars, localizeCopy } from '@lustre/shared';
import { getLocale } from '../../i18n/runtime';
import type { FollowUp, FollowUpItem, PatientRequirement, Requirement } from '../day/data';
import {
    dateKey,
    formatDate,
    formatTime12,
    keyParts,
    monthShort,
    relativeDayLabel,
    todayKey,
} from '../day/time';

const DAY_MS = 86_400_000;

/** Keeps a date on one line when what comes before it is long. */
const NO_BREAK = '\u00a0';

function say(copy: string, vars?: CopyVars): string {
    return localizeCopy(getLocale(), copy, vars);
}

export function openOf<T extends { status: Requirement['status'] }>(rows: readonly T[] | undefined): T[] {
    return (rows ?? []).filter((row) => row.status !== 'done');
}

type Translate = (copy: string) => string;

/** A visit that will not happen takes the requirements its procedures brought and nobody was told about. */
function clearsSome(rows: readonly Pick<Requirement, 'status' | 'byHand'>[] | undefined): boolean {
    return (rows ?? []).some((row) => row.status === 'pending' && !row.byHand);
}

const CLEARED = 'Requirements they were not told about are cleared.';

export function cancelNotice(rows: Parameters<typeof clearsSome>[0], t: Translate): string {
    if (!clearsSome(rows)) {
        return t('The slot goes back on the day and the patient keeps their record. Nothing is deleted.');
    }
    const slot = t('The slot goes back on the day and the patient keeps their record.');
    return `${slot} ${t(CLEARED)}`;
}

export function noShowNotice(rows: Parameters<typeof clearsSome>[0], t: Translate): string {
    const slot = t('They did not come. The slot goes back on the day and the visit is left unbooked.');
    return clearsSome(rows) ? `${slot} ${t(CLEARED)}` : slot;
}

export function listOf(names: readonly string[]): string {
    return names.join(getLocale() === 'ar' ? '، ' : ', ');
}

/** "today" or "22 Dec". */
export function shortDay(at: string): string {
    const key = dateKey(at);
    if (key === todayKey()) return say('today');
    return `${keyParts(key).day} ${monthShort(key)}`;
}

function whenAndWho(copy: string, withWho: string, at: string | null, who: string | null): string {
    if (at === null) return '';
    const when = shortDay(at);
    return who ? say(withWho, { when, who }) : say(copy, { when });
}

/** One line under the name, where the state is not shown another way. */
export function stateLine(row: Requirement): string {
    if (row.status === 'done')
        return whenAndWho('Done {when}', 'Done {when} by {who}', row.doneAt, row.doneBy);
    if (row.status === 'requested') {
        return whenAndWho('Requested {when}', 'Requested {when} by {who}', row.requestedAt, row.requestedBy);
    }
    return say('Pending, not told yet');
}

/** What follows the state's own word in the patient's list. */
export function stateDetail(row: Requirement): string {
    if (row.status === 'done') return whenAndWho('{when}', '{when} by {who}', row.doneAt, row.doneBy);
    if (row.status === 'requested') {
        return whenAndWho('{when}', '{when} by {who}', row.requestedAt, row.requestedBy);
    }
    return whenAndWho('added {when}', 'added {when} by {who}', row.addedAt, row.addedBy);
}

export const STATE_NAME = {
    pending: 'Pending',
    requested: 'Requested',
    done: 'Done',
} as const satisfies Record<Requirement['status'], string>;

function daysSince(at: string): number {
    const from = Date.parse(`${dateKey(at)}T00:00:00Z`);
    const to = Date.parse(`${todayKey()}T00:00:00Z`);
    return Math.max(Math.round((to - from) / DAY_MS), 0);
}

export function waitingLine(item: FollowUpItem): string {
    if (item.status === 'requested' && item.requestedAt) {
        const days = daysSince(item.requestedAt);
        if (days === 0) return say('told today');
        return days === 1 ? say('told 1 day ago') : say('told {count} days ago', { count: days });
    }
    const days = daysSince(item.addedAt);
    if (days === 0) return say('today');
    return days === 1 ? say('1 day') : say('{count} days', { count: days });
}

export function isToday(group: Pick<FollowUp, 'visit'>): boolean {
    return group.visit !== null && dateKey(group.visit.startsAt) === todayKey();
}

function visitDay(startsAt: string): string {
    const day = relativeDayLabel(dateKey(startsAt));
    const words = dateKey(startsAt) === todayKey() ? `${day} ${formatTime12(startsAt)}` : day;
    return words.replaceAll(' ', NO_BREAK);
}

/** What it is for and when: "Implant · Sun 3 Jan". */
export function forWhat(group: Pick<FollowUp, 'visit' | 'procedures'>): string {
    const procedures = listOf(group.procedures);
    if (group.visit === null) {
        return procedures
            ? say('{procedure} · not booked yet', { procedure: procedures })
            : say('Not booked yet');
    }
    const day = visitDay(group.visit.startsAt);
    return procedures ? `${procedures} · ${day}` : day;
}

export function notDoneTitle(open: readonly { name: string }[]): string {
    const [only] = open;
    if (open.length === 1 && only) return say('{name} is not done', { name: only.name });
    return say('{count} requirements are not done', { count: open.length });
}

export function openCount(count: number): string {
    return count === 1 ? say('1 requirement not done') : say('{count} requirements not done', { count });
}

export interface RecordGroup {
    key: string;
    title: string;
    day: string | null;
    rows: PatientRequirement[];
}

function groupTitle(row: PatientRequirement): string {
    if (!row.current) return say('Earlier');
    if (row.procedureName) return say('Before {procedure}', { procedure: row.procedureName });
    return say('Before the next visit');
}

function groupKey(row: PatientRequirement): string {
    if (!row.current) return 'earlier';
    return row.procedureId ? `${row.procedureId}:${row.visit?.id ?? ''}` : 'by-hand';
}

/** Procedures in the order they come up, then what was added by hand, then history. */
function rankOf(row: PatientRequirement): number {
    if (!row.current) return Number.MAX_SAFE_INTEGER;
    if (!row.procedureId) return Number.MAX_SAFE_INTEGER - 1;
    return row.visit ? Date.parse(row.visit.startsAt) : Number.MAX_SAFE_INTEGER - 2;
}

export function recordGroups(rows: readonly PatientRequirement[]): RecordGroup[] {
    const sorted = [...rows].sort((a, b) => rankOf(a) - rankOf(b));
    const groups = new Map<string, RecordGroup>();
    for (const row of sorted) {
        const key = groupKey(row);
        const day =
            row.current && row.procedureId && row.visit ? formatDate(dateKey(row.visit.startsAt)) : null;
        const group = groups.get(key) ?? { key, title: groupTitle(row), day, rows: [] };
        group.rows.push(row);
        groups.set(key, group);
    }
    return [...groups.values()];
}

export interface HistoryLine {
    key: string;
    day: string;
    text: string;
}

function toldText(row: PatientRequirement): string {
    const { requestedVia: via, requestedBy: who } = row;
    if (via === 'whatsapp') return who ? say('Told on WhatsApp by {who}', { who }) : say('Told on WhatsApp');
    return who ? say('Told in person or by phone by {who}', { who }) : say('Told in person or by phone');
}

function historyDay(at: string): string {
    return dateKey(at) === todayKey() ? say('Today') : shortDay(at);
}

export function historyOf(row: PatientRequirement): HistoryLine[] {
    const lines: HistoryLine[] = [];
    const { addedBy, procedureName, doneBy } = row;
    let added = addedBy ? say('Added by {who}', { who: addedBy }) : say('Added by hand');
    if (procedureName) added = say('Added with {procedure}', { procedure: procedureName });
    lines.push({ key: 'added', day: historyDay(row.addedAt), text: added });

    if (row.requestedAt) lines.push({ key: 'told', day: historyDay(row.requestedAt), text: toldText(row) });
    if (row.doneAt) {
        const text = doneBy ? say('Marked done by {who}', { who: doneBy }) : say('Marked done');
        lines.push({ key: 'done', day: historyDay(row.doneAt), text });
    }
    return lines;
}
