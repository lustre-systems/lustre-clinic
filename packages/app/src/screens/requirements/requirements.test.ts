import { afterEach, describe, expect, it } from 'bun:test';
import path from 'node:path';
import { COPY_AR, DEFAULT_REQUIREMENT_TEMPLATE, isoAt, todayKey } from '@lustre/shared';
import { setRuntimeLocale } from '../../i18n/runtime';
import type { FollowUp, FollowUpItem, PatientRequirement, RequirementName } from '../day/data/types';
import { addDays } from '../day/time';
import { type PickedName, pickedFrom, pickerRows, toChoices, togglePicked } from './choices';
import {
    cancelNotice,
    forWhat,
    historyOf,
    noShowNotice,
    notDoneTitle,
    openOf,
    recordGroups,
    stateLine,
    waitingLine,
} from './copy';
import { followUpLists } from './followUp';
import { requirementMessage, whatsAppUrl } from './message';

const NOON = 12 * 60;

function daysFromNow(days: number): string {
    return isoAt(addDays(todayKey(), days), NOON);
}

function row(over: Partial<PatientRequirement> = {}): PatientRequirement {
    return {
        id: 'r',
        requirementId: 'n',
        name: 'Vitamin D',
        status: 'pending',
        byHand: false,
        note: null,
        addedAt: daysFromNow(0),
        addedBy: 'Dr. Nour',
        requestedAt: null,
        requestedBy: null,
        requestedVia: null,
        doneAt: null,
        doneBy: null,
        procedureId: 'implant',
        procedureName: 'Implant',
        visit: { id: 'v', startsAt: daysFromNow(4) },
        current: true,
        ...over,
    };
}

function item(over: Partial<FollowUpItem> = {}): FollowUpItem {
    return {
        id: 'i',
        name: 'Vitamin D',
        status: 'pending',
        addedAt: daysFromNow(-4),
        requestedAt: null,
        ...over,
    };
}

function group(over: Partial<FollowUp> = {}): FollowUp {
    return {
        key: 'k',
        patient: { id: 'p', name: 'Hoda Samir', phone: '+201005550142' },
        visit: null,
        procedures: ['Implant'],
        whatsappApp: 'regular',
        items: [item()],
        ...over,
    };
}

const requested = { status: 'requested' as const, requestedAt: daysFromNow(0), requestedBy: 'Front desk' };

afterEach(() => setRuntimeLocale('en'));

describe('the words for a state', () => {
    it('say who and when, and leave out a phone with no name', () => {
        expect(stateLine(row())).toBe('Pending, not told yet');
        expect(stateLine(row(requested))).toBe('Requested today by Front desk');
        expect(stateLine(row({ ...requested, requestedBy: null }))).toBe('Requested today');
    });

    it('count how long each one has waited', () => {
        expect(waitingLine(item())).toBe('4 days');
        expect(waitingLine(item({ addedAt: daysFromNow(-1) }))).toBe('1 day');
        const told = { status: 'requested' as const, requestedAt: daysFromNow(-6) };
        expect(waitingLine(item(told))).toBe('told 6 days ago');
        expect(waitingLine(item({ ...told, requestedAt: daysFromNow(0) }))).toBe('told today');
    });

    it('say what it is for and when', () => {
        expect(forWhat(group())).toBe('Implant · not booked yet');
        expect(forWhat(group({ procedures: [] }))).toBe('Not booked yet');
        const today = { id: 'v', startsAt: daysFromNow(0) };
        expect(forWhat(group({ visit: today }))).toBe('Implant · Today\u00a012:00\u00a0PM');
        const tomorrow = { id: 'v', startsAt: daysFromNow(1) };
        expect(forWhat(group({ visit: tomorrow }))).toBe('Implant · Tomorrow');
    });

    it('name the one that is missing at check-in, or count them', () => {
        expect(notDoneTitle([{ name: 'Vitamin D' }])).toBe('Vitamin D is not done');
        expect(notDoneTitle([{ name: 'a' }, { name: 'b' }])).toBe('2 requirements are not done');
    });

    it('tell the story so far', () => {
        const told = row({ ...requested, requestedVia: 'whatsapp' });
        const lines = historyOf(told).map((line) => `${line.day}: ${line.text}`);
        expect(lines).toEqual(['Today: Added with Implant', 'Today: Told on WhatsApp by Front desk']);
    });

    it('have Arabic for every one of them', async () => {
        const source = await Bun.file(path.join(import.meta.dir, 'copy.ts')).text();
        const calls = source.matchAll(/(?:say|whenAndWho)\(([^;]*?)\)/gs);
        const literals = [...calls].flatMap((call) => [...(call[1] ?? '').matchAll(/'([^']*[a-z][^']*)'/g)]);
        const copy = literals.map((match) => match[1] ?? '');
        expect(copy.length).toBeGreaterThan(30);
        expect(copy.filter((value) => !(value in COPY_AR))).toEqual([]);
        for (const state of ['Pending', 'Requested', 'Done']) expect(state in COPY_AR).toBe(true);
    });
});

describe('an appointment from a server without requirements', () => {
    it('has nothing open', () => {
        expect(openOf(undefined)).toEqual([]);
    });
});

describe('the patient’s list', () => {
    it('groups by procedure, then by hand, then history', () => {
        const byHand = { procedureId: null, procedureName: null };
        const rows = [
            row({ id: 'old', current: false, status: 'done' }),
            row({ id: 'hand', ...byHand }),
            row({ id: 'implant' }),
        ];
        const titles = recordGroups(rows).map((entry) => entry.title);
        expect(titles).toEqual(['Before Implant', 'Before the next visit', 'Earlier']);
        expect(recordGroups(rows)[1]?.day).toBeNull();
    });
});

describe('the lists on Reminders', () => {
    it('put a group on both when part of it was told, and count patients once', () => {
        const both = group({ items: [item(), item({ id: 'j', ...requested })] });
        const other = group({ key: 'k2', items: [item({ id: 'l', ...requested })] });
        const lists = followUpLists([both, other]);
        expect(lists.toTell.map((entry) => entry.items.length)).toEqual([1]);
        expect(lists.waiting).toHaveLength(2);
        expect(lists.waitingPatients).toBe(1);
    });
});

describe('picking names', () => {
    const names: RequirementName[] = [
        { id: '1', name: 'Fasting', active: true, procedures: [] },
        { id: '2', name: 'Panorama film', active: false, procedures: [] },
    ];

    it('offers the ones that are on, and to add what is typed when it is not one of them', () => {
        expect(pickerRows(names, [], '')).toEqual({ rows: [{ id: '1', name: 'Fasting' }], addable: null });
        expect(pickerRows(names, [], 'Fast').addable).toBe('Fast');
        expect(pickerRows(names, [], ' fasting ').addable).toBeNull();
    });

    it('reuses a name that is turned off instead of making it twice', () => {
        expect(pickedFrom(names, 'panorama FILM')).toEqual({ id: '2', name: 'Panorama film' });
        expect(pickedFrom(names, ' HbA1c ')).toEqual({ id: null, name: 'HbA1c' });
    });

    it('keeps a typed name on the list until it is unticked', () => {
        const typed: PickedName = { id: null, name: 'HbA1c' };
        const picked = togglePicked([], typed);
        expect(pickerRows(names, picked, '').rows).toHaveLength(2);
        expect(toChoices(picked)).toEqual([{ name: 'HbA1c' }]);
        expect(togglePicked(picked, typed)).toEqual([]);
    });
});

describe('what cancelling clears', () => {
    const say = (copy: string) => copy;

    it('is said only when a procedure brought something nobody was told about', () => {
        expect(cancelNotice([row()], say)).toContain('not told about are cleared');
        expect(cancelNotice([row()], say)).not.toContain('Nothing is deleted');
        expect(noShowNotice([row()], say)).toContain('not told about are cleared');
    });

    it('promises nothing is deleted when what is there stays', () => {
        const kept = [row({ status: 'requested' }), row({ status: 'done' }), row({ byHand: true })];
        expect(cancelNotice(kept, say)).toContain('Nothing is deleted');
        expect(cancelNotice(undefined, say)).toContain('Nothing is deleted');
        expect(noShowNotice(kept, say)).not.toContain('cleared');
    });
});

describe('the message', () => {
    const base = { name: 'Hoda Samir', clinic: 'Nile Dental', requirements: ['Vitamin D', 'CBCT'] };

    it('reads as the clinic wrote it', () => {
        const startsAt = isoAt('2027-01-03', 17 * 60);
        expect(requirementMessage(DEFAULT_REQUIREMENT_TEMPLATE, { ...base, startsAt })).toBe(
            'Hello Hoda Samir, please do the following before your appointment on Sun 3 Jan at 5:00 PM: Vitamin D, CBCT. Thank you, Nile Dental.',
        );
        expect(requirementMessage(undefined, { ...base, startsAt: null })).toContain('your next appointment');
    });

    it('dates an Arabic message in Arabic on a phone set to English', () => {
        const startsAt = isoAt('2027-01-03', 17 * 60);
        const message = requirementMessage('قبل {{visit}}: {{requirements}}', { ...base, startsAt });
        expect(message).toContain('5:00 م');
        expect(message).toContain('Vitamin D، CBCT');
        expect(message).not.toMatch(/[\u2066-\u2069]/);
    });

    it('goes to the patient’s number, whole', () => {
        const url = whatsAppUrl('+20 100 555 0142', 'a & b');
        expect(url).toBe('https://wa.me/201005550142?text=a%20%26%20b');
    });
});
