import { type EditableKind, isAnswered, isEditable } from '../components/customFields';
import type { CustomQuestion, Patient, QuestionnaireGap } from '../data/types';
import { MAX_NOTES_LENGTH, type PatientForm } from '../patientForm';

export type BasicField = 'name' | 'phone' | 'age' | 'gender';

export type EditableQuestion = CustomQuestion & { kind: EditableKind };

export type Step = { kind: 'basic'; field: BasicField } | { kind: 'question'; question: EditableQuestion };

const BASICS: readonly BasicField[] = ['name', 'phone', 'age', 'gender'];

export function stepsFor(questions: CustomQuestion[], gaps?: readonly QuestionnaireGap[]): Step[] {
    const only = gaps ? new Set(gaps.map((gap) => gap.key)) : null;
    const asked = questions.filter(isEditable).filter((question) => only === null || only.has(question.key));
    const basics: Step[] = only === null ? BASICS.map((field) => ({ kind: 'basic', field })) : [];
    return [...basics, ...asked.map((question): Step => ({ kind: 'question', question }))];
}

export function stepKey(step: Step): string {
    return step.kind === 'basic' ? step.field : `q:${step.question.key}`;
}

export function answerAt(form: PatientForm, step: Step): string {
    return step.kind === 'basic' ? form[step.field] : (form.answers[step.question.key] ?? '');
}

export function withValue(form: PatientForm, step: Step, value: string): PatientForm {
    if (step.kind === 'basic') return { ...form, [step.field]: value };
    return { ...form, answers: { ...form.answers, [step.question.key]: value } };
}

function isSkipped(step: Step, form: PatientForm, start: PatientForm, updating: boolean): boolean {
    const value = answerAt(form, step);
    if (!isAnswered(value)) return true;
    return updating && value.trim() === answerAt(start, step).trim();
}

export function skippedQuestions(
    steps: readonly Step[],
    form: PatientForm,
    start: PatientForm,
    updating: boolean,
): Set<string> {
    const keys = new Set<string>();
    for (const step of steps) {
        if (step.kind === 'question' && isSkipped(step, form, start, updating)) keys.add(step.question.key);
    }
    return keys;
}

export function progressOf(index: number, total: number): number {
    if (total <= 0) return 0;
    return Math.min(1, Math.max(0, (index + 1) / total));
}

const SECONDS_PER_QUESTION = 12;

export function timeLeftCopy(index: number, total: number): string {
    const left = total - index - 1;
    if (left <= 0) return 'Last question';
    if (left * SECONDS_PER_QUESTION <= 75) return 'About a minute left';
    return 'A few minutes left';
}

export type NotesPick = 'both' | 'record' | 'typed';

export function notesClash(draft: PatientForm, onFile: PatientForm): boolean {
    const typed = draft.notes.trim();
    const kept = onFile.notes.trim();
    return typed !== '' && kept !== '' && typed !== kept;
}

function notesOf(draft: PatientForm, onFile: PatientForm, pick: NotesPick | null): string {
    if (draft.notes.trim() === '') return onFile.notes;
    if (!notesClash(draft, onFile)) return draft.notes;
    if (pick === 'typed') return draft.notes;
    if (pick === 'both') return `${onFile.notes.trim()}\n\n${draft.notes.trim()}`;
    return onFile.notes;
}

export function notesUnresolved(clash: boolean, pick: NotesPick | null, bothFit: boolean): boolean {
    return clash && (pick === null || (pick === 'both' && !bothFit));
}

export function bothNotesFit(draft: PatientForm, onFile: PatientForm): boolean {
    return notesOf(draft, onFile, 'both').length <= MAX_NOTES_LENGTH;
}

export function ontoRecord(
    draft: PatientForm,
    onFile: PatientForm,
    notes: NotesPick | null = null,
): PatientForm {
    const keep = (typed: string, kept: string) => (isAnswered(typed) ? typed : kept);
    const answers = { ...onFile.answers };
    for (const [key, value] of Object.entries(draft.answers)) answers[key] = keep(value, answers[key] ?? '');

    return {
        ...onFile,
        name: keep(draft.name, onFile.name),
        phone: keep(draft.phone, onFile.phone),
        email: keep(draft.email, onFile.email),
        age: keep(draft.age, onFile.age),
        gender: keep(draft.gender, onFile.gender),
        notes: notesOf(draft, onFile, notes),
        answers,
    };
}

export function matchOf(matches: readonly Patient[] | undefined, creating: boolean): Patient | null {
    if (!creating || !matches || matches.length === 0) return null;
    return matches[0] ?? null;
}

export type OnFileChoice = 'update' | 'new';

export type Choice = { kind: OnFileChoice; key: string };

type Lookup = 'none' | 'pending' | 'failed' | 'done';

export function lookupOf(enabled: boolean, query: { data: unknown; error: unknown }): Lookup {
    if (!enabled) return 'none';
    if (query.data !== undefined) return 'done';
    return query.error ? 'failed' : 'pending';
}

export function choiceKey(match: Patient | null, phone: string): string {
    return match ? `patient:${match.id}` : `phone:${phone.trim()}`;
}

export function chosenFor<K>(choice: { kind: K; key: string } | null, key: string): K | null {
    return choice !== null && choice.key === key ? choice.kind : null;
}

type ReviewAction = 'save' | 'updateMatch';

export function reviewActionOf(gate: {
    lookup: Lookup;
    matched: boolean;
    chosen: OnFileChoice | null;
    updateReady: boolean;
    saveReady: boolean;
}): ReviewAction | null {
    if (gate.lookup === 'pending') return null;
    if (!gate.matched && gate.lookup !== 'failed') return gate.saveReady ? 'save' : null;
    if (gate.chosen === 'update') return gate.matched && gate.updateReady ? 'updateMatch' : null;
    if (gate.chosen === 'new') return gate.saveReady ? 'save' : null;
    return null;
}

export type ActiveStep = { key: string; index: number };

export function activeIndexOf(steps: readonly Step[], active: ActiveStep): number {
    const found = steps.findIndex((step) => stepKey(step) === active.key);
    if (found >= 0) return found;
    return Math.min(active.index, steps.length - 1);
}
