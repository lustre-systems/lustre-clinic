import { describe, expect, it } from 'bun:test';
import { latinDigits } from '../../../components/domain/patientDraft';
import { fromDraft } from '../components/customFields';
import type { CustomQuestion, Patient, QuestionnaireGap } from '../data/types';
import { ageDigits, emptyForm, formOf, MAX_NOTES_LENGTH, updateInputOf } from '../patientForm';
import {
    activeIndexOf,
    answerAt,
    bothNotesFit,
    choiceKey,
    chosenFor,
    lookupOf,
    matchOf,
    notesClash,
    notesUnresolved,
    ontoRecord,
    progressOf,
    reviewActionOf,
    skippedQuestions,
    stepKey,
    stepsFor,
    timeLeftCopy,
    withValue,
} from './steps';

const question = (over: Partial<CustomQuestion> = {}): CustomQuestion => ({
    id: 'q1',
    key: 'allergic',
    label: 'Allergic to any medicine?',
    labelAr: null,
    kind: 'boolean',
    options: null,
    required: false,
    sortOrder: 0,
    active: true,
    ...over,
});

const allergic = question();
const taking = question({ id: 'q2', key: 'taking', label: 'Taking any medicine now?', kind: 'text' });
const visitDate = question({ id: 'q3', key: 'last', label: 'Last visit', kind: 'date' });

const patient = (over: Partial<Patient> = {}): Patient => ({
    id: 'p1',
    ref: '912',
    name: 'On file',
    phone: '+201005552841',
    email: null,
    birthDate: null,
    gender: 'female',
    custom: { allergic: true, taking: 'Aspirin' },
    notes: 'Keep this',
    legacyRef: null,
    branchId: 'b1',
    createdAt: '2026-01-01T00:00:00.000Z',
    age: 34,
    ...over,
});

const gap = (key: string): QuestionnaireGap => ({
    key,
    label: key,
    labelAr: null,
    required: false,
    reason: 'unanswered',
});

describe('self-fill steps', () => {
    it('asks the basics then every editable question for a new patient', () => {
        const steps = stepsFor([allergic, taking, visitDate]);
        expect(steps.map(stepKey)).toEqual(['name', 'phone', 'age', 'gender', 'q:allergic', 'q:taking']);
    });

    it('asks only the gaps on an existing record', () => {
        const steps = stepsFor([allergic, taking, visitDate], [gap('taking'), gap('last')]);
        expect(steps.map(stepKey)).toEqual(['q:taking']);
    });

    it('reads and writes basics and answers', () => {
        const [name, , , , first] = stepsFor([allergic]);
        if (!name || !first) throw new Error('missing steps');
        const form = withValue(withValue(emptyForm([allergic]), name, 'Mona'), first, 'true');
        expect(answerAt(form, name)).toBe('Mona');
        expect(answerAt(form, first)).toBe('true');
    });

    it('flags blank answers as skipped, and unchanged gap answers when updating', () => {
        const steps = stepsFor([allergic, taking]);
        const start = emptyForm([allergic, taking]);
        const typed = { ...start, answers: { allergic: 'true', taking: '' } };
        expect([...skippedQuestions(steps, typed, start, false)]).toEqual(['taking']);

        const stale = { ...start, answers: { allergic: 'true', taking: 'old' } };
        expect([...skippedQuestions(steps, stale, stale, true)]).toEqual(['allergic', 'taking']);
    });

    it('keeps what is on file wherever the patient left a blank', () => {
        const onFile = formOf(patient(), [allergic, taking]);
        const draft = {
            ...emptyForm([allergic, taking]),
            name: 'Mona Fathy',
            answers: { allergic: 'false', taking: '' },
        };
        const merged = ontoRecord(draft, onFile);
        expect(merged.name).toBe('Mona Fathy');
        expect(merged.age).toBe('34');
        expect(merged.gender).toBe('female');
        expect(merged.notes).toBe('Keep this');
        expect(merged.email).toBe('');
        expect(ontoRecord({ ...draft, email: 'mona@example.com' }, onFile).email).toBe('mona@example.com');
        expect(merged.answers).toEqual({ allergic: 'false', taking: 'Aspirin' });
    });

    it('keeps desk notes on a matched update, and asks when the record has its own', () => {
        const onFile = formOf(patient(), [allergic, taking]);
        const draft = { ...emptyForm([allergic, taking]), notes: 'Prefers mornings' };

        const bare = formOf(patient({ notes: null }), [allergic, taking]);
        expect(notesClash(draft, bare)).toBe(false);
        expect(ontoRecord(draft, bare).notes).toBe('Prefers mornings');
        expect(notesClash({ ...draft, notes: ' Keep this ' }, onFile)).toBe(false);

        expect(notesClash(draft, onFile)).toBe(true);
        expect(ontoRecord(draft, onFile).notes).toBe('Keep this');
        expect(ontoRecord(draft, onFile, 'record').notes).toBe('Keep this');
        expect(ontoRecord(draft, onFile, 'typed').notes).toBe('Prefers mornings');
        expect(ontoRecord(draft, onFile, 'both').notes).toBe('Keep this\n\nPrefers mornings');
        expect(bothNotesFit(draft, onFile)).toBe(true);
        expect(bothNotesFit({ ...draft, notes: 'x'.repeat(MAX_NOTES_LENGTH) }, onFile)).toBe(false);
    });

    it('leaves an answer given elsewhere during the session alone', () => {
        const base = formOf(patient({ custom: {} }), [allergic, taking]);
        const live = formOf(patient({ custom: { allergic: true } }), [allergic, taking]);
        const typed = { ...base, answers: { ...base.answers, taking: 'Aspirin' } };
        const requires = { requireAge: false, requireGender: false };

        const stale = updateInputOf('p1', typed, live, [allergic, taking], requires);
        expect(stale?.custom).toEqual({ allergic: '', taking: 'Aspirin' });
        const stable = updateInputOf('p1', typed, base, [allergic, taking], requires);
        expect(stable?.custom).toEqual({ taking: 'Aspirin' });
    });

    it('only warns about a phone on file while creating', () => {
        expect(matchOf([patient()], true)?.id).toBe('p1');
        expect(matchOf([patient()], false)).toBeNull();
        expect(matchOf([], true)).toBeNull();
    });

    it('reports progress and time left', () => {
        expect(progressOf(0, 4)).toBe(0.25);
        expect(progressOf(3, 4)).toBe(1);
        expect(progressOf(0, 0)).toBe(0);
        expect(timeLeftCopy(3, 4)).toBe('Last question');
        expect(timeLeftCopy(0, 4)).toBe('About a minute left');
        expect(timeLeftCopy(0, 12)).toBe('A few minutes left');
    });

    it('keeps the active question when the gaps shrink', () => {
        const steps = stepsFor([allergic, taking, visitDate]);
        const onTaking = { key: 'q:taking', index: 5 };
        const shrunk = steps.filter((step) => stepKey(step) !== 'q:allergic');
        const keys = steps.map(stepKey);
        const shrunkKeys = shrunk.map(stepKey);
        expect(keys[activeIndexOf(steps, onTaking)]).toBe('q:taking');
        expect(shrunkKeys[activeIndexOf(shrunk, onTaking)]).toBe('q:taking');

        const gone = shrunk.filter((step) => stepKey(step) !== 'q:taking');
        expect(activeIndexOf(gone, onTaking)).toBe(gone.length - 1);
        expect(activeIndexOf([], onTaking)).toBe(-1);
    });

    it('binds an on-file choice to the patient it was made for', () => {
        const a = choiceKey(patient(), '0100');
        const b = choiceKey(patient({ id: 'p2' }), '0100');
        expect(chosenFor({ kind: 'update', key: a }, a)).toBe('update');
        expect(chosenFor({ kind: 'update', key: a }, b)).toBeNull();
        expect(choiceKey(null, ' 0100 ')).toBe('phone:0100');
    });

    it('waits for the phone lookup before saving, and asks after a failure', () => {
        expect(lookupOf(false, { data: undefined, error: undefined })).toBe('none');
        expect(lookupOf(true, { data: undefined, error: undefined })).toBe('pending');
        expect(lookupOf(true, { data: undefined, error: new Error('x') })).toBe('failed');
        expect(lookupOf(true, { data: [], error: new Error('x') })).toBe('done');

        const gate = { matched: false, chosen: null, updateReady: true, saveReady: true } as const;
        expect(reviewActionOf({ ...gate, lookup: 'pending' })).toBeNull();
        expect(reviewActionOf({ ...gate, lookup: 'done' })).toBe('save');
        expect(reviewActionOf({ ...gate, lookup: 'none' })).toBe('save');
        expect(reviewActionOf({ ...gate, lookup: 'failed' })).toBeNull();
        expect(reviewActionOf({ ...gate, lookup: 'failed', chosen: 'new' })).toBe('save');
        expect(reviewActionOf({ ...gate, lookup: 'failed', chosen: 'update' })).toBeNull();
        expect(reviewActionOf({ ...gate, lookup: 'done', matched: true })).toBeNull();
        expect(reviewActionOf({ ...gate, lookup: 'done', matched: true, chosen: 'update' })).toBe(
            'updateMatch',
        );
        expect(
            reviewActionOf({ ...gate, lookup: 'done', matched: true, chosen: 'new', saveReady: false }),
        ).toBeNull();
    });

    it('reads Arabic-Indic digits in ages and number answers', () => {
        expect(latinDigits('٠١٠٠ ۵۶')).toBe('0100 56');
        expect(ageDigits('٣٥')).toBe('35');
        expect(ageDigits('35')).toBe('35');
        expect(fromDraft(question({ kind: 'number' }), '٣٫٥')).toBe(3.5);
        expect(fromDraft(question({ kind: 'number' }), '12')).toBe(12);
    });
});

describe('notes choice', () => {
    it('needs a pick when the notes clash', () => {
        expect(notesUnresolved(true, null, true)).toBe(true);
        expect(notesUnresolved(false, null, true)).toBe(false);
    });

    it('treats a stale "keep both" as unresolved once both no longer fit', () => {
        expect(notesUnresolved(true, 'both', true)).toBe(false);
        expect(notesUnresolved(true, 'both', false)).toBe(true);
        expect(notesUnresolved(true, 'record', false)).toBe(false);
        expect(notesUnresolved(true, 'typed', false)).toBe(false);
    });
});
