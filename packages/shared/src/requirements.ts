import { REQUIREMENT_PLACEHOLDERS, type RequirementPlaceholder } from './constants.ts';
import type { AppointmentStatus, Locale, RequirementStatus } from './enums.ts';
import { fillTemplate } from './reminder.ts';

// The rules for which visit a requirement belongs to, shared by the server and the copy of it a
// phone-only clinic runs. Everything here works on one patient's rows.

export interface RequirementItem {
    id: string;
    requirementId: string;
    /** Null when it was added by hand. */
    procedureId: string | null;
    appointmentId: string | null;
    /** The visit whose "next procedure" planned it, until a booking takes it. */
    planVisitId: string | null;
    status: RequirementStatus;
    doneAt: Date | null;
    removedAt: Date | null;
}

export interface RequirementVisit {
    id: string;
    startsAt: Date;
    status: AppointmentStatus;
    /** The patient came in, so `procedureIds` is what the visit holds and not what was booked. */
    arrived: boolean;
    procedureIds: readonly string[];
}

export interface RequirementBook<T extends RequirementItem = RequirementItem> {
    items: readonly T[];
    visits: readonly RequirementVisit[];
    /** Midnight of the clinic's day: a visit from an earlier day is never "the next visit". */
    dayStart: Date;
}

const DAY_MS = 86_400_000;

export function isOpenRequirement(item: RequirementItem): boolean {
    return item.removedAt === null && item.status !== 'done';
}

function isLive(visit: RequirementVisit | undefined): boolean {
    return visit?.status === 'booked' || visit?.status === 'checked_in';
}

function isFinished(visit: RequirementVisit | undefined): boolean {
    return visit?.status === 'awaiting_payment' || visit?.status === 'done';
}

function byStart(a: RequirementVisit, b: RequirementVisit): number {
    return a.startsAt.getTime() - b.startsAt.getTime();
}

function holds(visit: RequirementVisit | undefined, procedureId: string | null): boolean {
    return visit !== undefined && procedureId !== null && visit.procedureIds.includes(procedureId);
}

function ownVisit(item: RequirementItem, book: RequirementBook): RequirementVisit | undefined {
    return book.visits.find((visit) => visit.id === item.appointmentId);
}

function isAhead(visit: RequirementVisit, book: RequirementBook): boolean {
    return visit.status === 'checked_in' || (visit.status === 'booked' && visit.startsAt >= book.dayStart);
}

function nextVisit(book: RequirementBook): RequirementVisit | undefined {
    const ahead = book.visits.filter((visit) => isAhead(visit, book));
    return ahead.sort(byStart)[0];
}

/** Whether the visit already has this requirement for this procedure under its own name. */
function hasOwn(visit: RequirementVisit, item: RequirementItem, book: RequirementBook): boolean {
    return book.items.some(
        (other) =>
            other.appointmentId === visit.id &&
            other.removedAt === null &&
            other.procedureId === item.procedureId &&
            other.requirementId === item.requirementId,
    );
}

/** A visit has finished since it was done, so it was done for that one and not for the next. */
function usedUp(item: RequirementItem, book: RequirementBook): boolean {
    if (item.doneAt === null) return false;
    const doneDay = item.doneAt.getTime() - DAY_MS;
    return book.visits.some((visit) => isFinished(visit) && visit.startsAt.getTime() >= doneDay);
}

function isFor(item: RequirementItem, visit: RequirementVisit, book: RequirementBook): boolean {
    if (item.removedAt !== null || !isLive(visit)) return false;
    if (item.procedureId === null) return nextVisit(book)?.id === visit.id && !usedUp(item, book);
    if (!holds(visit, item.procedureId)) return false;
    if (item.appointmentId === visit.id) return true;
    return isOpenRequirement(item) && !hasOwn(visit, item, book);
}

export function requirementsFor<T extends RequirementItem>(visitId: string, book: RequirementBook<T>): T[] {
    const visit = book.visits.find((row) => row.id === visitId);
    if (!visit) return [];
    return book.items.filter((item) => isFor(item, visit, book));
}

/** The visit it has to be done before, or null while nothing is booked. */
export function visitOfRequirement(item: RequirementItem, book: RequirementBook): RequirementVisit | null {
    const own = ownVisit(item, book);
    if (own && isFor(item, own, book)) return own;
    const ahead = book.visits.filter((visit) => isAhead(visit, book) && isFor(item, visit, book));
    return ahead.sort(byStart)[0] ?? null;
}

/** The procedure went ahead without it, so there is nothing left to follow up. */
function isPast(item: RequirementItem, book: RequirementBook): boolean {
    if (item.procedureId === null) return false;
    const own = ownVisit(item, book);
    return isFinished(own) && holds(own, item.procedureId) && visitOfRequirement(item, book) === null;
}

export function needsFollowUp(item: RequirementItem, book: RequirementBook): boolean {
    return isOpenRequirement(item) && !isPast(item, book);
}

/** Whether it is about a visit still to come. The rest is the patient's history. */
export function isCurrentRequirement(item: RequirementItem, book: RequirementBook): boolean {
    if (item.removedAt !== null) return false;
    if (isOpenRequirement(item)) return !isPast(item, book);
    if (item.procedureId === null) return !usedUp(item, book);
    const own = ownVisit(item, book);
    return own === undefined ? item.planVisitId !== null : isLive(own);
}

/** The requirement names a procedure adds, by procedure ID. */
export type RequirementDefaults = ReadonlyMap<string, readonly string[]>;

export interface PlannedRequirements {
    /** Rows from an earlier plan that this one takes over. */
    take: string[];
    add: { procedureId: string; requirementId: string }[];
}

export type RequirementTarget = { appointmentId: string } | { planVisitId: string };

function isOn(item: RequirementItem, target: RequirementTarget): boolean {
    if ('appointmentId' in target) return item.appointmentId === target.appointmentId;
    return item.appointmentId === null && item.planVisitId === target.planVisitId;
}

function isUnbookedPlan(item: RequirementItem): boolean {
    return item.appointmentId === null && item.planVisitId !== null;
}

/** Whether an earlier row for the same procedure can serve this booking as it stands. */
function canTake(item: RequirementItem, target: RequirementTarget, book: RequirementBook): boolean {
    if (isOn(item, target)) return false;
    if ('appointmentId' in target && isUnbookedPlan(item)) return true;
    if (!isOpenRequirement(item)) return false;
    const own = ownVisit(item, book);
    if (!holds(own, item.procedureId)) return true;
    return !isLive(own) && !own?.arrived;
}

function isShared(item: RequirementItem, book: RequirementBook): boolean {
    const own = ownVisit(item, book);
    return isOpenRequirement(item) && isLive(own) && holds(own, item.procedureId) && !own?.arrived;
}

/**
 * What booking or planning `procedureIds` changes. A requirement still open for the same procedure
 * is taken over or shared, so one blood test is never asked for twice. A done one is not: planning
 * the procedure again adds a new one.
 */
export function planRequirements(
    procedureIds: readonly string[],
    target: RequirementTarget,
    defaults: RequirementDefaults,
    book: RequirementBook,
): PlannedRequirements {
    const taken = book.items.filter(
        (item) =>
            item.procedureId !== null &&
            procedureIds.includes(item.procedureId) &&
            canTake(item, target, book),
    );
    const takenIds = new Set(taken.map((item) => item.id));

    const openByHand = book.items.filter((item) => item.procedureId === null && isOpenRequirement(item));
    const alreadyHere = book.items.filter((item) => isOn(item, target) && item.removedAt === null);
    const covered = new Set([...openByHand, ...alreadyHere, ...taken].map((item) => item.requirementId));

    const add: PlannedRequirements['add'] = [];
    for (const procedureId of new Set(procedureIds)) {
        for (const requirementId of defaults.get(procedureId) ?? []) {
            if (covered.has(requirementId)) continue;
            const answered = book.items.some(
                (item) =>
                    item.procedureId === procedureId &&
                    item.requirementId === requirementId &&
                    (isOn(item, target) || isShared(item, book)),
            );
            if (answered) continue;
            covered.add(requirementId);
            add.push({ procedureId, requirementId });
        }
    }
    return { take: [...takenIds], add };
}

export interface DroppedRequirements {
    remove: string[];
    move: { id: string; procedureId: string; appointmentId: string | null }[];
}

/**
 * What happens to the rows of procedures that left a booking or a plan, or of a visit that was
 * cancelled. One the visit's other work also needs passes to that work, whatever its state. Of the
 * rest, Pending ones go, unless another booking still needs them, and Requested and Done ones stay. `kept` is the work still on it; the book already shows the change.
 */
export function dropRequirements(
    target: RequirementTarget,
    kept: readonly string[],
    defaults: RequirementDefaults,
    book: RequirementBook,
): DroppedRequirements {
    const dropped: DroppedRequirements = { remove: [], move: [] };
    const leaving = book.items.filter(
        (item) =>
            isOn(item, target) &&
            item.removedAt === null &&
            item.procedureId !== null &&
            !kept.includes(item.procedureId),
    );

    for (const item of leaving) {
        const heir = kept.find((procedureId) => defaults.get(procedureId)?.includes(item.requirementId));
        if (heir) {
            dropped.move.push({ id: item.id, procedureId: heir, appointmentId: item.appointmentId });
            continue;
        }
        if (item.status !== 'pending') continue;
        const other = book.visits
            .filter((visit) => visit.id !== item.appointmentId && !visit.arrived)
            .filter((visit) => isLive(visit) && holds(visit, item.procedureId) && !hasOwn(visit, item, book))
            .sort(byStart)[0];
        if (other && item.procedureId) {
            dropped.move.push({ id: item.id, procedureId: item.procedureId, appointmentId: other.id });
            continue;
        }
        dropped.remove.push(item.id);
    }
    return dropped;
}

/** Where the names on the form go in a procedure's list, around those turned off, which keep their places. */
export function placesAround(taken: readonly number[], count: number): number[] {
    const places: number[] = [];
    let next = 0;
    while (places.length < count) {
        if (!taken.includes(next)) places.push(next);
        next += 1;
    }
    return places;
}

export function requirementToken(placeholder: RequirementPlaceholder): string {
    return `{{${placeholder}}}`;
}

export const REQUIREMENT_TOKENS: readonly string[] = REQUIREMENT_PLACEHOLDERS.map(requirementToken);

const ARABIC = /[\u0600-\u06ff]/;

/** The visit and the commas are the app's words inside the clinic's message, so they follow its language. */
export function requirementMessageLocale(template: string): Locale {
    return ARABIC.test(template.replace(/\{\{?\s*\w+\s*\}?\}/g, '')) ? 'ar' : 'en';
}

export function renderRequirementMessage(
    template: string,
    values: { name: string; visit: string; requirements: readonly string[]; clinic: string },
): string {
    const comma = requirementMessageLocale(template) === 'ar' ? '، ' : ', ';
    const requirements = values.requirements.join(comma);
    return fillTemplate(template, { ...values, requirements }, REQUIREMENT_PLACEHOLDERS);
}
