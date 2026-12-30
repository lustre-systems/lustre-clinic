import { describe, expect, test } from 'bun:test';
import {
    dropRequirements,
    planRequirements,
    type RequirementBook,
    type RequirementItem,
    type RequirementVisit,
    renderRequirementMessage,
    requirementMessageLocale,
    requirementsFor,
} from './requirements.ts';

const IMPLANT = 'implant';
const CROWN = 'crown';
const VITAMIN_D = 'vitamin-d';
const DEFAULTS = new Map([
    [IMPLANT, [VITAMIN_D]],
    [CROWN, [VITAMIN_D]],
]);

function item(id: string, over: Partial<RequirementItem> = {}): RequirementItem {
    return {
        id,
        requirementId: VITAMIN_D,
        procedureId: IMPLANT,
        appointmentId: null,
        planVisitId: null,
        status: 'pending',
        doneAt: null,
        removedAt: null,
        ...over,
    };
}

function visit(id: string, day: number, over: Partial<RequirementVisit> = {}): RequirementVisit {
    const startsAt = new Date(Date.UTC(2027, 0, day, 12));
    return { id, startsAt, status: 'booked', arrived: false, procedureIds: [IMPLANT], ...over };
}

function book(items: RequirementItem[], visits: RequirementVisit[]): RequirementBook {
    return { items, visits, dayStart: new Date(Date.UTC(2027, 0, 2)) };
}

describe('which visit a requirement is for', () => {
    test('one added by hand skips a visit from an earlier day that was never closed', () => {
        const byHand = item('a', { procedureId: null });
        const held = book([byHand], [visit('missed', 1), visit('next', 3)]);
        expect(requirementsFor('missed', held)).toEqual([]);
        expect(requirementsFor('next', held)).toEqual([byHand]);
    });

    test('a second booking with its own does not also show the first one’s', () => {
        const first = item('first', { appointmentId: 'one' });
        const second = item('second', { appointmentId: 'two' });
        const held = book([first, second], [visit('one', 3), visit('two', 4)]);
        expect(requirementsFor('two', held)).toEqual([second]);
    });

    test('work taken off the visit in the chair stops its warning', () => {
        const own = item('a', { appointmentId: 'one' });
        const changed = visit('one', 3, { status: 'checked_in', arrived: true, procedureIds: [CROWN] });
        expect(requirementsFor('one', book([own], [changed]))).toEqual([]);
    });
});

describe('planning', () => {
    test('does not lean on one whose procedure is happening right now', () => {
        const today = item('a', { appointmentId: 'today' });
        const inChair = visit('today', 2, { status: 'checked_in', arrived: true });
        const held = book([today], [inChair, visit('next', 20)]);
        const planned = planRequirements([IMPLANT], { appointmentId: 'next' }, DEFAULTS, held);
        expect(planned).toEqual({ take: [], add: [{ procedureId: IMPLANT, requirementId: VITAMIN_D }] });
    });

    test('does not ask for what is already open by hand', () => {
        const byHand = item('a', { procedureId: null });
        const held = book([byHand], [visit('next', 3)]);
        const planned = planRequirements([IMPLANT], { appointmentId: 'next' }, DEFAULTS, held);
        expect(planned).toEqual({ take: [], add: [] });
    });
});

describe('dropping', () => {
    test('hands a Pending one to the other work on the visit that needs it', () => {
        const own = item('a', { appointmentId: 'one' });
        const held = book([own], [visit('one', 3, { procedureIds: [CROWN] })]);
        const dropped = dropRequirements({ appointmentId: 'one' }, [CROWN], DEFAULTS, held);
        expect(dropped).toEqual({
            remove: [],
            move: [{ id: 'a', procedureId: CROWN, appointmentId: 'one' }],
        });
    });
});

describe('the message', () => {
    const values = { name: 'Hoda', visit: 'your next appointment', clinic: 'Nile' };

    test('fills the clinic’s own wording, and leaves anything else alone', () => {
        const message = renderRequirementMessage('{{name}}: {{requirements}} before {{visit}} {{ref}}', {
            ...values,
            requirements: ['Vitamin D', 'CBCT'],
        });
        expect(message).toBe('Hoda: Vitamin D, CBCT before your next appointment {{ref}}');
    });

    test('reads the language from the words, not from the placeholders', () => {
        expect(requirementMessageLocale('مرحبًا {{name}}')).toBe('ar');
        expect(requirementMessageLocale('Hello {{name}}')).toBe('en');
        const message = renderRequirementMessage('المطلوب: {{requirements}}', {
            ...values,
            requirements: ['فيتامين د', 'CBCT'],
        });
        expect(message).toBe('المطلوب: فيتامين د، CBCT');
    });
});
