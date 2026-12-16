import { describe, expect, it } from 'bun:test';
import type { CustomQuestion, Patient, QuestionnaireGap } from '../data/types';
import { emptyForm, formOf } from '../patientForm';
import {
    answerAt,
    matchOf,
    ontoRecord,
    progressOf,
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
        expect(merged.answers).toEqual({ allergic: 'false', taking: 'Aspirin' });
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
});
