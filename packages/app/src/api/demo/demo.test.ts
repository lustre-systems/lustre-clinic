import { afterEach, beforeEach, describe, expect, it, mock, setSystemTime } from 'bun:test';
import {
    instantAt,
    minutesOfDay,
    offsetForDate,
    pad2,
    REMINDER_TOKENS,
    todayKey,
    weekdayOf,
} from '@lustre/shared';

mock.module('@react-native-async-storage/async-storage', () => ({
    default: {
        getItem: () => Promise.resolve(null),
        setItem: () => Promise.resolve(),
        removeItem: () => Promise.resolve(),
        multiGet: () => Promise.resolve([]),
        multiSet: () => Promise.resolve(),
    },
}));

const { getDb, setDb } = await import('./db');
const { seedDemoDb } = await import('./seed');
const { appointmentHandlers } = await import('./handlers/appointment');
const { visitHandlers } = await import('./handlers/visit');
const { balanceHandlers } = await import('./handlers/balance');
const { branchHandlers } = await import('./handlers/branch');
const { patientHandlers } = await import('./handlers/patient');
const { procedureHandlers } = await import('./handlers/procedure');
const { settingsHandlers } = await import('./handlers/settings');
const { reminderHandlers } = await import('./handlers/reminder');
const { statsHandlers } = await import('./handlers/stats');
const { expenseHandlers } = await import('./handlers/expense');
const { resolve, hasHandler } = await import('./handlers');
const { DemoError } = await import('./rules');
const accessModule = await import('./access');
const { provisionDemo } = await import('./handlers/device');
const { nudgePendingInput, planNudges } = await import('../../notifications/schedule');

function today(): string {
    return todayKey();
}

function offsetMinutes(): number {
    return offsetForDate(today());
}

beforeEach(() => {
    setDb(seedDemoDb());
});

describe('the seeded day', () => {
    afterEach(() => {
        setSystemTime();
    });

    it('opens on a clinic that is open right now', () => {
        const schedule = settingsHandlers.schedule();
        expect(schedule).toHaveLength(7);

        const day = schedule.find((row) => row.weekday === weekdayOf(today()));
        if (!day) throw new Error('the seed left today closed');

        const minutes = minutesOfDay(Date.now());
        const now = `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`;
        expect(day.opensAt <= now).toBe(true);
        expect(day.closesAt >= now).toBe(true);
    });

    it('holds today at the branch the day view opens on', () => {
        const opensOn = branchHandlers.list({ includeInactive: false })[0];
        if (!opensOn) throw new Error('the seed registered no branches');

        const day = settingsHandlers.schedule().find((row) => row.weekday === weekdayOf(today()));
        expect(day?.branchId).toBe(opensOn.id);

        const appointments = appointmentHandlers.byDate({
            date: today(),
            offsetMinutes: offsetMinutes(),
        });

        expect(appointments.length).toBeGreaterThan(0);
        expect(appointments.every((row) => row.branchId === opensOn.id)).toBe(true);
    });

    it('books every appointment on a ten-minute boundary', () => {
        const offGrid = getDb()
            .appointments.filter((row) => minutesOfDay(row.startsAt) % 10 !== 0)
            .map((row) => row.startsAt.toString());

        expect(offGrid).toEqual([]);
    });

    it('opens and closes the clinic on the same boundary', () => {
        for (const day of settingsHandlers.schedule()) {
            expect(Number(day.opensAt.slice(3)) % 10).toBe(0);
            if (day.closesAt !== '23:59') expect(Number(day.closesAt.slice(3)) % 10).toBe(0);
        }
    });

    it('puts exactly one patient in the chair', () => {
        const db = getDb();

        const seated = db.visits.filter((visit) => {
            if (!visit.inChairAt) return false;
            const appointment = db.appointments.find((row) => row.id === visit.appointmentId);
            return appointment?.status === 'checked_in';
        });

        expect(seated).toHaveLength(1);
    });

    it('leaves a queue behind the chair, and nobody in it seated', () => {
        const db = getDb();

        const waiting = db.visits.filter((visit) => {
            const appointment = db.appointments.find((row) => row.id === visit.appointmentId);
            return appointment?.status === 'checked_in' && visit.inChairAt === null;
        });

        expect(waiting.length).toBeGreaterThan(0);
    });

    it('has someone at the desk, whose chair time is behind them', () => {
        const db = getDb();

        const atDesk = db.appointments.filter((row) => row.status === 'awaiting_payment');
        expect(atDesk).toHaveLength(1);

        const visit = db.visits.find((row) => row.appointmentId === atDesk[0]?.id);
        expect(visit?.inChairAt).toBeInstanceOf(Date);
        expect(visit?.inChairAt?.getTime()).toBeLessThan(Date.now());
    });

    it('gives every checked-in visit the procedures its booking planned', () => {
        const db = getDb();

        for (const visit of db.visits) {
            const planned = db.appointmentProcedures.filter(
                (line) => line.appointmentId === visit.appointmentId,
            );
            if (planned.length === 0) continue;

            const performed = db.visitProcedures.filter((line) => line.visitId === visit.id);
            const performedIds = performed.map((line) => line.procedureId);
            for (const line of planned) {
                expect(performedIds).toContain(line.procedureId);
            }

            expect(performed.length).toBe(planned.length);
        }
    });

    it('draws a day, a register, a catalogue and money', () => {
        setSystemTime(new Date(instantAt('2030-01-15', 12 * 60)));
        setDb(seedDemoDb());

        expect(
            appointmentHandlers.byDate({ date: today(), offsetMinutes: offsetMinutes() }).length,
        ).toBeGreaterThan(3);
        expect(patientHandlers.recent({ limit: 25 }).total).toBeGreaterThan(10);
        expect(procedureHandlers.tree({ includeInactive: false }).length).toBeGreaterThan(4);
        expect(balanceHandlers.outstanding().total).toBeGreaterThan(0);
        expect(
            reminderHandlers.pending({ dueOnly: true, limit: 100, offsetMinutes: 0 }).length,
        ).toBeGreaterThan(0);
    });

    it('keeps opening balances out of the day and inside what is owed', () => {
        const db = getDb();
        const carried = db.appointments.filter((row) => row.isOpeningBalance);
        expect(carried.length).toBeGreaterThan(0);

        const day = appointmentHandlers.byDate({ date: today(), offsetMinutes: offsetMinutes() });
        expect(day.some((row) => row.isOpeningBalance)).toBe(false);

        const owed = balanceHandlers.outstanding();
        const carriedPatients = new Set(carried.map((row) => row.patientId));
        expect(owed.patients.some((row) => carriedPatients.has(row.patientId))).toBe(true);
    });
});

describe('the Patients list, a page at a time', () => {
    it('walks the whole register once, in the order a single page would give', () => {
        const everyone = patientHandlers.recent({ limit: 100 });
        const seen: string[] = [];
        for (let offset = 0; offset < everyone.total; offset += 4) {
            const page = patientHandlers.recent({ limit: 4, offset });
            expect(page.total).toBe(everyone.total);
            seen.push(...page.patients.map((row) => row.id));
        }

        expect(seen).toEqual(everyone.patients.map((row) => row.id));
        expect(patientHandlers.recent({ limit: 4, offset: everyone.total }).patients).toEqual([]);
    });

    it('pages a search the same way', () => {
        const term = getDb().patients[0]?.phone.slice(-2) ?? '';
        const all = patientHandlers.search({ q: term, limit: 100 });
        const paged = [
            ...patientHandlers.search({ q: term, limit: 2 }),
            ...patientHandlers.search({ q: term, limit: 100, offset: 2 }),
        ];

        expect(paged.map((row) => row.id)).toEqual(all.map((row) => row.id));
    });

    it('answers balances for the page asked about only', () => {
        const owing = balanceHandlers.outstanding().patients;
        const first = owing[0];
        if (!first) throw new Error('the seed has nobody owing');

        const page = balanceHandlers.outstanding({ patientIds: [first.patientId] });

        expect(page.patients).toEqual([first]);
        expect(page.total).toBe(first.balance);
        expect(balanceHandlers.outstanding({ patientIds: [] }).patients).toEqual([]);
    });
});

describe('a visit, end to end', () => {
    it('books, checks in, prices and settles', () => {
        const db = getDb();
        const branch = db.branches[0];
        const patient = db.patients[3];
        const cleaning = db.procedureTypes.find((row) => row.name === 'Scaling & polishing');
        if (!branch || !patient || !cleaning) throw new Error('the seed is missing its fixtures');

        const startsAt = new Date(Date.now() + 9 * 24 * 3_600_000);

        const appointment = appointmentHandlers.create({
            patient: { kind: 'existing', patientId: patient.id },
            branchId: branch.id,
            startsAt: startsAt.toISOString(),
            durationMinutes: 30,
            procedures: [{ procedureId: cleaning.id, quantity: 1 }],
            offsetMinutes: 0,
        });

        expect(appointment.status).toBe('booked');
        expect(appointment.ref).toMatch(/^\d{6}-[A-Z0-9]{4}$/);

        appointment.startsAt = new Date();
        const visit = visitHandlers.checkIn({ appointmentId: appointment.id });
        const detail = visitHandlers.byId({ id: visit.id });

        expect(detail.procedures).toHaveLength(1);
        expect(detail.chargedTotal).toBe(cleaning.defaultPrice);

        const closed = visitHandlers.checkOut({
            visitId: visit.id,
            chargedTotal: cleaning.defaultPrice,
            paidTotal: 20_000,
            method: 'cash',
        });

        expect(closed.completedAt).toBeInstanceOf(Date);
        expect(closed.balance).toBe(cleaning.defaultPrice - 20_000);

        const settled = balanceHandlers.settle({
            patientId: patient.id,
            amount: closed.balance ?? 0,
            method: 'visa',
        });

        expect(settled.outstandingAfter).toBe(0);
        expect(visitHandlers.byId({ id: visit.id }).balance).toBe(0);
    });

    it('refuses to move an appointment once it is checked in, as the server does', () => {
        const db = getDb();
        const branch = db.branches[0];
        const patient = db.patients[1];
        if (!branch || !patient) throw new Error('the seed is missing its fixtures');

        const appointment = appointmentHandlers.create({
            patient: { kind: 'existing', patientId: patient.id },
            branchId: branch.id,
            startsAt: new Date(Date.now() + 10 * 24 * 3_600_000).toISOString(),
            durationMinutes: 30,
            offsetMinutes: 0,
        });

        appointment.startsAt = new Date();
        const startsAt = appointment.startsAt;
        visitHandlers.checkIn({ appointmentId: appointment.id });

        const later = new Date(startsAt.getTime() + 60 * 60_000).toISOString();
        let code: string | undefined;
        try {
            appointmentHandlers.update({ id: appointment.id, startsAt: later });
        } catch (error) {
            code = (error as { code?: string }).code;
        }

        expect(code).toBe('INVALID_STATUS_TRANSITION');
        expect(db.appointments.find((row) => row.id === appointment.id)?.startsAt.getTime()).toBe(
            startsAt.getTime(),
        );
    });

    it('takes a note on a visit that is already checked in, and clears it again', () => {
        const db = getDb();
        const branch = db.branches[0];
        const patient = db.patients[2];
        const cleaning = db.procedureTypes.find((row) => row.name === 'Scaling & polishing');
        if (!branch || !patient || !cleaning) throw new Error('the seed is missing its fixtures');

        const appointment = appointmentHandlers.create({
            patient: { kind: 'existing', patientId: patient.id },
            branchId: branch.id,
            startsAt: new Date(Date.now() + 11 * 24 * 3_600_000).toISOString(),
            durationMinutes: 30,
            procedures: [{ procedureId: cleaning.id, quantity: 1 }],
            offsetMinutes: 0,
        });

        expect(appointment.note).toBeNull();

        appointment.startsAt = new Date();
        visitHandlers.checkIn({ appointmentId: appointment.id });

        expect(
            appointmentHandlers.update({ id: appointment.id, note: 'Anxious about the drill.' }).note,
        ).toBe('Anxious about the drill.');

        expect(appointmentHandlers.byId({ id: appointment.id }).procedures).toHaveLength(1);

        expect(appointmentHandlers.update({ id: appointment.id, note: null }).note).toBeNull();
    });

    it('empties the chair into the longest wait when the patient goes to the desk', () => {
        const db = getDb();

        const seatedBefore = db.visits.find((visit) => {
            const appointment = db.appointments.find((row) => row.id === visit.appointmentId);
            return visit.inChairAt !== null && appointment?.status === 'checked_in';
        });
        if (!seatedBefore) throw new Error('the seed put nobody in the chair');

        const waiting = db.visits
            .filter((visit) => {
                const appointment = db.appointments.find((row) => row.id === visit.appointmentId);
                return visit.inChairAt === null && appointment?.status === 'checked_in';
            })
            .sort((a, b) => a.checkedInAt.getTime() - b.checkedInAt.getTime());

        const next = waiting[0];
        if (!next) throw new Error('the seed left nobody waiting');

        appointmentHandlers.awaitPayment({ id: seatedBefore.appointmentId, offsetMinutes: offsetMinutes() });

        expect(next.inChairAt).toBeInstanceOf(Date);
        expect(next.inChairAt?.getTime()).toBeGreaterThan(next.checkedInAt.getTime());
    });
});

describe('a walk-in, when the queue runs past midnight', () => {
    afterEach(() => {
        setSystemTime();
    });

    it('pushes a booking already past midnight instead of landing on it', () => {
        setSystemTime(new Date('2030-01-15T23:40:00.000Z'));

        const db = getDb();
        const branch = db.branches[0];
        const patient = db.patients[1];
        const walkUp = db.patients[2];
        if (!branch || !patient || !walkUp) throw new Error('the seed is missing its fixtures');

        const book = (startsAt: string) =>
            appointmentHandlers.create({
                patient: { kind: 'existing', patientId: patient.id },
                branchId: branch.id,
                startsAt,
                durationMinutes: 30,
                offsetMinutes: 0,
            });

        const lateTonight = book('2030-01-15T23:50:00.000Z');
        const pastMidnight = book('2030-01-16T00:20:00.000Z');

        appointmentHandlers.walkIn({
            patient: { kind: 'existing', patientId: walkUp.id },
            branchId: branch.id,
            durationMinutes: 30,
            offsetMinutes: 0,
        });

        expect(lateTonight.startsAt.toISOString()).toBe('2030-01-16T00:10:00.000Z');
        expect(pastMidnight.startsAt.toISOString()).toBe('2030-01-16T00:40:00.000Z');
    });
});

describe('the chair, when someone leaves the queue by another door', () => {
    function seated(): number {
        const db = getDb();
        return db.visits.filter((visit) => {
            if (!visit.inChairAt) return false;
            const appointment = db.appointments.find((row) => row.id === visit.appointmentId);
            return appointment?.status === 'checked_in';
        }).length;
    }

    it('does not seat the next patient off one who never held the chair', () => {
        const db = getDb();

        const waiting = db.visits.find((visit) => {
            const appointment = db.appointments.find((row) => row.id === visit.appointmentId);
            return appointment?.status === 'checked_in' && visit.inChairAt === null;
        });
        if (!waiting) throw new Error('the seed left nobody waiting');

        expect(seated()).toBe(1);

        appointmentHandlers.awaitPayment({ id: waiting.appointmentId, offsetMinutes: offsetMinutes() });

        expect(seated()).toBe(1);
    });

    it('seats the next patient when the one in the chair is deleted', () => {
        const db = getDb();

        const inChair = db.visits.find((visit) => {
            if (!visit.inChairAt) return false;
            const appointment = db.appointments.find((row) => row.id === visit.appointmentId);
            return appointment?.status === 'checked_in' && appointment.channel !== 'walk_in';
        });
        if (!inChair) throw new Error('the seed seated nobody on a desk booking');

        const waiting = db.visits.find((visit) => {
            const appointment = db.appointments.find((row) => row.id === visit.appointmentId);
            return appointment?.status === 'checked_in' && visit.inChairAt === null;
        });
        if (!waiting) throw new Error('the seed left nobody waiting');

        visitHandlers.delete({ visitId: inChair.id, offsetMinutes: offsetMinutes() });

        expect(getDb().visits.find((row) => row.id === inChair.id)).toBeUndefined();
        expect(getDb().visits.find((row) => row.id === waiting.id)?.inChairAt).not.toBeNull();
        expect(getDb().appointments.find((row) => row.id === inChair.appointmentId)?.status).toBe('booked');
    });

    it('still seats the next patient off the one who did hold it', () => {
        const db = getDb();

        const inChair = db.visits.find((visit) => {
            if (!visit.inChairAt) return false;
            const appointment = db.appointments.find((row) => row.id === visit.appointmentId);
            return appointment?.status === 'checked_in';
        });
        if (!inChair) throw new Error('the seed seated nobody');

        appointmentHandlers.awaitPayment({ id: inChair.appointmentId, offsetMinutes: offsetMinutes() });

        expect(seated()).toBe(1);
        expect(getDb().visits.find((row) => row.id === inChair.id)?.inChairAt).not.toBeNull();
    });

    it('seats the next patient just after midnight UTC, on the clinic’s day', () => {
        setSystemTime(new Date('2026-10-10T00:20:00.000Z'));
        try {
            setDb(seedDemoDb());
            const db = getDb();
            const inChair = db.visits.find((visit) => {
                if (!visit.inChairAt) return false;
                const appointment = db.appointments.find((row) => row.id === visit.appointmentId);
                return appointment?.status === 'checked_in';
            });
            if (!inChair) throw new Error('the seed seated nobody');

            appointmentHandlers.awaitPayment({ id: inChair.appointmentId, offsetMinutes: offsetMinutes() });

            expect(seated()).toBe(1);
        } finally {
            setSystemTime();
        }
    });
});

describe('the refusals a demo runs into', () => {
    it('refuses a double booking with SLOT_OVERLAP', () => {
        const db = getDb();
        const branch = db.branches[0];
        const patient = db.patients[1];
        if (!branch || !patient) throw new Error('the seed is missing its fixtures');

        const startsAt = new Date(Date.now() + 10 * 24 * 3_600_000).toISOString();
        const book = () =>
            appointmentHandlers.create({
                patient: { kind: 'existing', patientId: patient.id },
                branchId: branch.id,
                startsAt,
                durationMinutes: 30,
                offsetMinutes: 0,
            });

        book();
        expect(book).toThrow(DemoError);

        try {
            book();
        } catch (error) {
            expect((error as InstanceType<typeof DemoError>).code).toBe('SLOT_OVERLAP');
        }
    });

    it('cancels a booking on a future day and lets the same slot be booked again', () => {
        const db = getDb();
        const branch = db.branches[0];
        const patient = db.patients[1];
        if (!branch || !patient) throw new Error('the seed is missing its fixtures');

        const startsAt = new Date(Date.now() + 10 * 24 * 3_600_000).toISOString();
        const book = () =>
            appointmentHandlers.create({
                patient: { kind: 'existing', patientId: patient.id },
                branchId: branch.id,
                startsAt,
                durationMinutes: 30,
                offsetMinutes: 0,
            });

        const first = book();
        expect(appointmentHandlers.cancel({ id: first.id }).status).toBe('cancelled');

        const rebooked = book();
        expect(rebooked.id).not.toBe(first.id);
        expect(rebooked.status).toBe('booked');
    });

    it('refuses a payment larger than the balance', () => {
        const owing = balanceHandlers.outstanding().patients[0];
        if (!owing) throw new Error('the seed left nobody owing');

        expect(() =>
            balanceHandlers.settle({
                patientId: owing.patientId,
                amount: owing.balance + 1,
                method: 'cash',
            }),
        ).toThrow('a payment may not exceed what the patient owes');
    });

    it('refuses a payment of nothing', () => {
        const owing = balanceHandlers.outstanding().patients[0];
        if (!owing) throw new Error('the seed left nobody owing');

        for (const amount of [0, -500]) {
            expect(() =>
                balanceHandlers.settle({ patientId: owing.patientId, amount, method: 'cash' }),
            ).toThrow(DemoError);
        }
    });

    it('refuses a tooth on a procedure that is not done on one', () => {
        const db = getDb();
        const cleaning = db.procedureTypes.find((row) => row.name === 'Scaling & polishing');
        const visit = db.visits.find((row) => row.completedAt === null);
        if (!cleaning || !visit) throw new Error('the seed is missing its fixtures');

        expect(() =>
            visitHandlers.setProcedures({
                visitId: visit.id,
                procedures: [{ procedureId: cleaning.id, quantity: 1, tooth: 'UL6' }],
            }),
        ).toThrow('that procedure is not done on a specific tooth');
    });
});

describe('what the clinic requires on a patient', () => {
    function codeOf(run: () => unknown): string | null {
        try {
            run();
            return null;
        } catch (error) {
            return (error as InstanceType<typeof DemoError>).code;
        }
    }

    const register = (details: { birthDate?: string | null; gender?: string | null }) =>
        patientHandlers.create({
            name: 'Nadia Hassan',
            phone: '01012345678',
            custom: { diabetic: false },
            ...details,
        });

    const book = (details: { birthDate?: string | null; gender?: string | null }) => {
        const branch = getDb().branches[0];
        if (!branch) throw new Error('the seed is missing its fixtures');
        return appointmentHandlers.create({
            patient: { kind: 'new', name: 'Walk-up Wael', phone: '01099999999', ...details },
            branchId: branch.id,
            startsAt: new Date(Date.now() + 12 * 24 * 3_600_000).toISOString(),
            durationMinutes: 30,
            offsetMinutes: 0,
        });
    };

    it('by default refuses a patient without an age, and takes one without a sex', () => {
        expect(settingsHandlers.get()).toMatchObject({ requireAge: true, requireGender: false });
        expect(codeOf(() => register({}))).toBe('AGE_REQUIRED');
        expect(codeOf(() => book({ birthDate: null }))).toBe('AGE_REQUIRED');
        expect(register({ birthDate: '1990-01-01' }).gender).toBeNull();
    });

    it('with age off, registers, books and clears an age', () => {
        settingsHandlers.update({ requireAge: false });

        const created = register({});
        expect(created.age).toBeNull();
        expect(codeOf(() => book({}))).toBeNull();

        const aged = patientHandlers.update({ id: created.id, birthDate: '1990-01-01' });
        expect(aged.age).not.toBeNull();
        expect(patientHandlers.update({ id: created.id, birthDate: null }).birthDate).toBeNull();
    });

    it('with sex on, refuses to register, book or clear without one', () => {
        settingsHandlers.update({ requireGender: true });

        expect(codeOf(() => register({ birthDate: '1990-01-01' }))).toBe('GENDER_REQUIRED');
        expect(codeOf(() => book({ birthDate: '1990-01-01', gender: ' ' }))).toBe('GENDER_REQUIRED');

        const created = register({ birthDate: '1990-01-01', gender: 'female' });
        expect(codeOf(() => patientHandlers.update({ id: created.id, gender: null }))).toBe(
            'GENDER_REQUIRED',
        );
        expect(codeOf(() => patientHandlers.update({ id: created.id, birthDate: null }))).toBe(
            'AGE_REQUIRED',
        );
    });

    it('turned on, still edits a seeded patient who has no age', () => {
        const ageless = getDb().patients.find((row) => row.birthDate === null);
        if (!ageless) throw new Error('the seed has nobody without an age');

        expect(patientHandlers.update({ id: ageless.id, notes: 'Prefers mornings' }).age).toBeNull();
    });
});

describe('moving an appointment', () => {
    function fixtures() {
        const db = getDb();
        const branch = db.branches[0];
        const patient = db.patients[1];
        const procedure = db.procedureTypes.find((row) => row.name === 'Scaling & polishing');
        if (!branch || !patient || !procedure) throw new Error('the seed is missing its fixtures');
        return { db, branch, patient, procedure };
    }

    it('keeps the ref, plan and note, and takes the reminder with it', () => {
        const { db, branch, patient, procedure } = fixtures();
        const { reminderLeadHours } = settingsHandlers.get();
        const startsAt = new Date(Date.now() + 12 * 24 * 3_600_000);

        const booked = appointmentHandlers.create({
            patient: { kind: 'existing', patientId: patient.id },
            branchId: branch.id,
            startsAt: startsAt.toISOString(),
            durationMinutes: 30,
            procedures: [{ procedureId: procedure.id }],
            note: 'Sensitive on the left',
            offsetMinutes: 0,
        });
        const ref = booked.ref;
        expect(db.reminders.some((row) => row.appointmentId === booked.id)).toBe(true);

        const later = new Date(startsAt.getTime() + 15 * 60_000);
        const moved = appointmentHandlers.update({ id: booked.id, startsAt: later.toISOString() });

        expect(moved.id).toBe(booked.id);
        expect(moved.startsAt.getTime()).toBe(later.getTime());
        expect(moved.ref).toBe(ref);
        expect(moved.note).toBe('Sensitive on the left');
        expect(moved.status).toBe('booked');
        expect(
            db.appointmentProcedures
                .filter((line) => line.appointmentId === booked.id)
                .map((line) => line.procedureId),
        ).toEqual([procedure.id]);

        const reminder = db.reminders.find((row) => row.appointmentId === booked.id);
        expect(reminder?.dueAt.getTime()).toBe(later.getTime() - reminderLeadHours * 3_600_000);
    });

    it('keeps a quoted price through a repricing and bills it at check-in', () => {
        const { db, branch, patient, procedure } = fixtures();
        const startsAt = new Date(Date.now() + 14 * 24 * 3_600_000);

        const booked = appointmentHandlers.create({
            patient: { kind: 'existing', patientId: patient.id },
            branchId: branch.id,
            startsAt: startsAt.toISOString(),
            durationMinutes: 30,
            procedures: [{ procedureId: procedure.id }],
            offsetMinutes: 0,
        });
        const quoteOf = () =>
            appointmentHandlers.byId({ id: booked.id }).procedures.map((line) => line.quotedPrice);
        expect(quoteOf()).toEqual([null]);

        appointmentHandlers.update({
            id: booked.id,
            procedures: [{ procedureId: procedure.id, quotedPrice: 12_300 }],
        });
        expect(quoteOf()).toEqual([12_300]);

        appointmentHandlers.update({ id: booked.id, note: 'moved rooms' });
        expect(quoteOf()).toEqual([12_300]);

        const row = db.appointments.find((candidate) => candidate.id === booked.id);
        if (!row) throw new Error('the booking went missing');
        row.startsAt = new Date();
        const visit = visitHandlers.checkIn({ appointmentId: booked.id });
        expect(visitHandlers.byId({ id: visit.id }).procedures.map((line) => line.unitPrice)).toEqual([
            12_300,
        ]);
    });

    it('refuses a move onto another booking with SLOT_OVERLAP', () => {
        const { branch, patient } = fixtures();
        const startsAt = new Date(Date.now() + 13 * 24 * 3_600_000);
        const book = (at: Date) =>
            appointmentHandlers.create({
                patient: { kind: 'existing', patientId: patient.id },
                branchId: branch.id,
                startsAt: at.toISOString(),
                durationMinutes: 30,
                offsetMinutes: 0,
            });

        book(startsAt);
        const second = book(new Date(startsAt.getTime() + 60 * 60_000));

        try {
            appointmentHandlers.update({ id: second.id, startsAt: startsAt.toISOString() });
            throw new Error('the move was not refused');
        } catch (error) {
            expect((error as InstanceType<typeof DemoError>).code).toBe('SLOT_OVERLAP');
        }
    });
});

describe('the dispatch table', () => {
    it('answers every procedure the app can call', () => {
        expect(hasHandler('appointment.byDate')).toBe(true);
        expect(hasHandler('visit.checkOut')).toBe(true);
        expect(hasHandler('nope.missing')).toBe(false);

        expect(hasHandler('toString')).toBe(false);
        expect(hasHandler('constructor')).toBe(false);

        const report = resolve(
            'stats.summary',
            { from: today(), to: today(), offsetMinutes: offsetMinutes() },
            { token: null, deviceId: null, role: null, label: null },
        );

        expect(report).toMatchObject({ appointments: { total: expect.any(Number) } });
    });

    it('reports the day the stats screen asks for', () => {
        const summary = statsHandlers.summary({
            from: today(),
            to: today(),
            offsetMinutes: offsetMinutes(),
        });

        expect(summary.appointments.total).toBeGreaterThan(0);
        expect(summary.visits.outstanding).toBeGreaterThan(0);
    });
});

describe('changing the reminder lead time', () => {
    function book(daysAway: number) {
        const db = getDb();
        const branch = db.branches[0];
        const patient = db.patients[1];
        if (!branch || !patient) throw new Error('the seed is missing its fixtures');

        return appointmentHandlers.create({
            patient: { kind: 'existing', patientId: patient.id },
            branchId: branch.id,
            startsAt: new Date(Date.now() + daysAway * 24 * 3_600_000).toISOString(),
            durationMinutes: 30,
            offsetMinutes: 0,
        });
    }

    function reminderFor(appointmentId: string) {
        const row = getDb().reminders.find((reminder) => reminder.appointmentId === appointmentId);
        if (!row) throw new Error('expected a reminder');
        return row;
    }

    it('moves the reminders already booked', () => {
        const booked = book(20);

        settingsHandlers.update({ reminderLeadHours: 6 });

        expect(reminderFor(booked.id).dueAt.getTime()).toBe(booked.startsAt.getTime() - 6 * 3_600_000);
    });

    it('leaves a reminder that is no longer pending', () => {
        const booked = book(21);
        const reminder = reminderFor(booked.id);
        reminderHandlers.markSent({ id: reminder.id });
        const untouched = reminder.dueAt.getTime();

        settingsHandlers.update({ reminderLeadHours: 6 });

        expect(reminderFor(booked.id).dueAt.getTime()).toBe(untouched);
    });

    it('leaves every reminder when some other setting is the one being saved', () => {
        const booked = book(22);
        const untouched = reminderFor(booked.id).dueAt.getTime();

        settingsHandlers.update({ reminderTemplate: 'See you {{date}}.' });

        expect(reminderFor(booked.id).dueAt.getTime()).toBe(untouched);
    });
});

describe('lab work', () => {
    let daysAway = 23;

    function book(needsLab?: boolean) {
        daysAway += 1;
        const db = getDb();
        const branch = db.branches[0];
        const patient = db.patients[1];
        if (!branch || !patient) throw new Error('the seed is missing its fixtures');

        return appointmentHandlers.create({
            patient: { kind: 'existing', patientId: patient.id },
            branchId: branch.id,
            startsAt: new Date(Date.now() + daysAway * 24 * 3_600_000).toISOString(),
            durationMinutes: 30,
            needsLab,
            offsetMinutes: 0,
        });
    }

    function reminderOf(appointmentId: string) {
        return reminderHandlers
            .pending({ dueOnly: false, limit: 200, offsetMinutes: 0 })
            .find((row) => row.appointmentId === appointmentId);
    }

    it('books without a lab unless asked', () => {
        expect(book().labStatus).toBeNull();
        expect(book(true).labStatus).toBe('pending');
    });

    it('switches on and off, and keeps work that is already back', () => {
        const booked = book();

        expect(appointmentHandlers.update({ id: booked.id, needsLab: true }).labStatus).toBe('pending');
        expect(appointmentHandlers.markLabReady({ id: booked.id }).labStatus).toBe('ready');
        expect(appointmentHandlers.update({ id: booked.id, needsLab: true }).labStatus).toBe('ready');
        expect(appointmentHandlers.update({ id: booked.id, needsLab: false }).labStatus).toBeNull();
    });

    it('marks ready only what is pending', () => {
        expect(appointmentHandlers.markLabReady({ id: book().id }).labStatus).toBeNull();
    });

    it('puts the lab status on the reminder', () => {
        const booked = book(true);
        expect(reminderOf(booked.id)?.labStatus).toBe('pending');

        appointmentHandlers.markLabReady({ id: booked.id });
        expect(reminderOf(booked.id)?.labStatus).toBe('ready');
    });

    it('seeds a crown still at the lab', () => {
        expect(getDb().appointments.some((row) => row.labStatus === 'pending')).toBe(true);
    });
});

describe('the reminder message the demo renders', () => {
    function firstPending() {
        const [reminder] = reminderHandlers.pending({ dueOnly: false, limit: 100, offsetMinutes: 0 });
        if (!reminder) throw new Error('expected a pending reminder');
        return reminder;
    }

    it('substitutes the time chip into the message and the WhatsApp link', () => {
        settingsHandlers.update({ reminderTemplate: 'Be here at {{time}}.' });

        const reminder = firstPending();
        const expected = `Be here at ${reminder.startsAt.toISOString().slice(11, 16)}.`;

        expect(reminder.message).toBe(expected);
        expect(new URL(reminder.whatsAppUrl).searchParams.get('text')).toBe(expected);
        expect(reminder.whatsAppUrl).not.toContain('%7B');
    });

    it('encodes the message so the WhatsApp link carries all of it', () => {
        settingsHandlers.update({
            clinicName: 'Smile & Co #1 + Kids',
            reminderTemplate: 'موعدك الساعة {{time}}\n{{clinic}} 100%?',
        });

        const reminder = firstPending();
        const url = new URL(reminder.whatsAppUrl);

        expect([...url.searchParams.keys()]).toEqual(['text']);
        expect(url.hash).toBe('');
        expect(url.searchParams.get('text')).toBe(reminder.message);
        expect(reminder.message).toBe(
            `موعدك الساعة ${reminder.startsAt.toISOString().slice(11, 16)}\nSmile & Co #1 + Kids 100%?`,
        );
    });

    it('resolves every chip the settings pane offers', () => {
        settingsHandlers.update({ reminderTemplate: REMINDER_TOKENS.join(' ') });

        expect(firstPending().message).not.toMatch(/[{}]/);
    });

    it('names the branch the appointment is at', () => {
        settingsHandlers.update({ reminderTemplate: 'See you at {{branch}}.' });

        const reminder = firstPending();
        const appointment = getDb().appointments.find((row) => row.id === reminder.appointmentId);
        const branch = getDb().branches.find((row) => row.id === appointment?.branchId);

        expect(branch?.name).toBeTruthy();
        expect(reminder.message).toBe(`See you at ${branch?.name}.`);
    });

    it('still resolves a template saved in the old single braces', () => {
        settingsHandlers.update({ reminderTemplate: 'See you at {time}.' });

        const reminder = firstPending();

        expect(reminder.message).toBe(`See you at ${reminder.startsAt.toISOString().slice(11, 16)}.`);
    });

    it('sends the seeded default with no braces left in it', () => {
        expect(firstPending().message).not.toMatch(/[{}]/);
    });
});

describe('roles', () => {
    const { admit, shownTo } = accessModule;

    function paidVisit() {
        const db = getDb();
        const payment = db.payments[0];
        const visit = db.visits.find((row) => row.id === payment?.visitId);
        const appointment = db.appointments.find((row) => row.id === visit?.appointmentId);
        if (!visit || !appointment) throw new Error('the seed has no paid visit');
        return { visit, patientId: appointment.patientId };
    }

    function as(role: 'admin' | 'doctor' | 'secretary') {
        return provisionDemo(role, null).token;
    }

    it('refuses a doctor every payment procedure, as the server does', () => {
        const token = as('doctor');
        for (const path of ['balance.outstanding', 'balance.settle', 'stats.summary', 'visit.setPaid']) {
            expect(() => admit(path, token)).toThrow(DemoError);
        }
        expect(admit('visit.checkOut', token).role).toBe('doctor');
    });

    it('shows a doctor a finished visit’s procedures, and no charge, price or payment', () => {
        const { visit, patientId } = paidVisit();
        const caller = admit('visit.byId', as('doctor'));

        const read = shownTo('visit.byId', visitHandlers.byId({ id: visit.id }), caller) as {
            chargedTotal: unknown;
            payments: unknown;
            procedures: { unitPrice: unknown }[];
        };
        expect(read.chargedTotal).toBeNull();
        expect(read.payments).toBeNull();
        expect(read.procedures.every((line) => line.unitPrice === null)).toBe(true);

        const record = shownTo('patient.byId', patientHandlers.byId({ id: patientId }), caller) as {
            history: { completedAt: unknown; chargedTotal: unknown; paidTotal: unknown }[];
        };
        expect(record.history.every((entry) => entry.paidTotal === null)).toBe(true);
        const finished = record.history.filter((entry) => entry.completedAt !== null);
        expect(finished.every((entry) => entry.chargedTotal === null)).toBe(true);
    });

    it('does not let a doctor reopen a finished visit, or set the clinic up', () => {
        const token = as('doctor');
        expect(() => admit('visit.reopen', token)).toThrow(DemoError);
        expect(() => admit('procedure.update', token)).toThrow(DemoError);
        expect(() => admit('settings.update', token, { clinicName: 'Mine' })).toThrow(DemoError);
        expect(admit('settings.update', token, { reminderLeadHours: 12 }).role).toBe('doctor');
        expect(admit('procedure.update', as('admin')).role).toBe('admin');
    });

    it('leaves the secretary and a phone with no role everything', () => {
        const { visit } = paidVisit();
        for (const token of [as('secretary'), null]) {
            const caller = admit('visit.byId', token);
            const read = shownTo('visit.byId', visitHandlers.byId({ id: visit.id }), caller) as {
                payments: unknown;
            };
            expect(read.payments).not.toBeNull();
        }
    });

    it('keeps the clinic’s figures and what procedures cost to the admin', () => {
        for (const role of ['secretary', 'doctor'] as const) {
            const token = as(role);
            for (const path of ['stats.overview', 'stats.trend', 'balance.summary', 'balance.takings']) {
                expect(() => admit(path, token)).toThrow(DemoError);
            }
            const caller = admit('procedure.list', token);
            const list = shownTo('procedure.list', procedureHandlers.list(), caller) as { cost: unknown }[];
            expect(list.every((row) => row.cost === null)).toBe(true);
        }
        expect(admit('balance.outstanding', as('secretary')).role).toBe('secretary');

        const admin = admit('procedure.list', as('admin'));
        const list = shownTo('procedure.list', procedureHandlers.list(), admin) as { cost: unknown }[];
        expect(list.some((row) => typeof row.cost === 'number' && row.cost > 0)).toBe(true);
    });

    it('turns a phone with no role away once provisioning is required', () => {
        getDb().settings.requireProvisioning = true;
        expect(() => admit('settings.get', null)).toThrow(DemoError);
        expect(admit('device.redeem', null).role).toBeNull();
    });

    it('lets only the admin issue codes, and a revoked phone nothing at all', () => {
        const admin = admit('device.issue', as('admin'));
        expect(() => admit('device.issue', as('secretary'))).toThrow(DemoError);

        const issued = resolve('device.issue', { role: 'doctor', label: 'Surgery' }, admin) as {
            id: string;
            payload: string;
        };
        const code = issued.payload.split(':').pop() ?? '';
        const doctor = resolve(
            'device.redeem',
            { code },
            { token: null, deviceId: null, role: null, label: null },
        ) as {
            token: string;
        };
        resolve('device.revoke', { grantId: issued.id }, admin);

        expect(() => admit('settings.get', doctor.token)).toThrow(DemoError);
    });
});

describe('the reminders due from the notify time', () => {
    const HOUR = 3_600_000;
    const DAY = (() => {
        const at = new Date();
        at.setUTCDate(at.getUTCDate() + 40);
        at.setUTCHours(0, 0, 0, 0);
        return at.getTime();
    })();
    const onDay = (hours: number) => new Date(DAY + hours * HOUR);

    let morning = '';
    let evening = '';
    let booked: string[] = [];

    function book(startsAt: Date): string {
        const db = getDb();
        const branch = db.branches[0];
        const patient = db.patients[1];
        if (!branch || !patient) throw new Error('the seed is missing its fixtures');

        return appointmentHandlers.create({
            patient: { kind: 'existing', patientId: patient.id },
            branchId: branch.id,
            startsAt: startsAt.toISOString(),
            durationMinutes: 30,
            offsetMinutes: 0,
        }).id;
    }

    function dueAt(now: Date, input: { offsetMinutes: number; throughToday?: boolean }): string[] {
        setSystemTime(now);
        try {
            return reminderHandlers
                .pending({ dueOnly: true, limit: 200, ...input })
                .map((row) => row.appointmentId)
                .filter((id) => booked.includes(id));
        } finally {
            setSystemTime();
        }
    }

    beforeEach(() => {
        settingsHandlers.update({ reminderLeadHours: 24, reminderNotifyAt: '17:00' });
        for (const reminder of getDb().reminders) reminder.status = 'skipped';
        morning = book(onDay(24 + 10));
        evening = book(onDay(24 + 20));
        booked = [morning, evening, book(onDay(48 + 1))];
    });

    afterEach(() => {
        setSystemTime();
    });

    it('lists only what is due by now before the notify time', () => {
        expect(dueAt(onDay(11), { offsetMinutes: 0 })).toEqual([morning]);
    });

    it('lists the rest of the day from the notify time, and stops at midnight', () => {
        expect(dueAt(onDay(17), { offsetMinutes: 0 })).toEqual([morning, evening]);
    });

    it('reads the day from offsetMinutes', () => {
        expect(dueAt(onDay(13 + 59 / 60), { offsetMinutes: 180 })).toEqual([morning]);
        expect(dueAt(onDay(14), { offsetMinutes: 180 })).toEqual([morning, evening]);
    });

    it('arms the notify time from the morning, before anything is due', () => {
        expect(dueAt(onDay(9), { offsetMinutes: 0 })).toEqual([]);

        const pendingCount = dueAt(onDay(9), nudgePendingInput(0)).length;
        expect(pendingCount).toBe(2);

        const plan = planNudges({
            notifyAt: 17 * 60,
            repeatMinutes: 30,
            pendingCount,
            dismissedOn: null,
            today: '2026-09-28',
            now: instantAt('2026-09-28', 9 * 60),
        });
        expect(plan.silent).toBe('pending');
        expect(plan.at[0]).toEqual(new Date(instantAt('2026-09-28', 17 * 60)));
    });
});

describe('stats', () => {
    function everything() {
        const to = today();
        return { from: '2000-01-01', to, offsetMinutes: offsetForDate(to), fromOffsetMinutes: 120 };
    }

    it('makes profit revenue less what the lines cost, branch by branch', () => {
        const figures = statsHandlers.overview(everything());

        expect(figures.revenue).toBeGreaterThan(0);
        expect(figures.cost).toBeGreaterThan(0);
        expect(figures.profit).toBe(figures.revenue - figures.cost);
        expect(figures.branches.reduce((sum, row) => sum + row.profit, 0)).toBe(figures.profit);
        expect(figures.branches.every((row) => row.workingDays > 0)).toBe(true);
    });

    it('keeps a visit’s cost as it was when it was priced', () => {
        const before = statsHandlers.overview(everything()).cost;
        for (const row of getDb().procedureTypes) {
            procedureHandlers.update({ id: row.id, cost: row.cost + 10_000 });
        }
        expect(statsHandlers.overview(everything()).cost).toBe(before);
    });

    it('answers a trend in the order it was asked', () => {
        const range = everything();
        const empty = { from: '2001-01-01', to: '2001-12-31', offsetMinutes: 120 };
        const points = statsHandlers.trend({ periods: [empty, range] });

        expect(points.map((point) => point.revenue > 0)).toEqual([false, true]);
    });

    it('adds the monthly expenses only when the view asks for them', () => {
        const without = statsHandlers.overview(everything());
        const withExpenses = statsHandlers.overview({ ...everything(), withExpenses: true });

        expect(without.expenses).toBe(0);
        expect(withExpenses.expenses).toBeGreaterThan(0);
        expect(withExpenses.cost).toBe(without.cost + withExpenses.expenses);
        expect(withExpenses.profit).toBe(withExpenses.revenue - withExpenses.cost);
        expect(withExpenses.branches.reduce((sum, row) => sum + row.profit, 0)).toBe(
            withExpenses.profit + withExpenses.clinicWideExpenses,
        );
    });

    it('counts a branch-tagged bill for that branch and an untagged one as clinic-wide', () => {
        getDb().expenses.length = 0;
        const [maadi] = getDb().branches;
        const month = '2001-05';
        const range = { from: '2001-05-01', to: '2001-05-31', offsetMinutes: 120, withExpenses: true };
        const rent = expenseHandlers.createCategory({ name: 'Cleaning' });
        expenseHandlers.create({ categoryId: rent.id, month, amount: 700_000, branchId: maadi?.id });
        expenseHandlers.create({ categoryId: rent.id, month, amount: 100_000 });
        const gone = expenseHandlers.create({ categoryId: rent.id, month, amount: 5_000 });
        expenseHandlers.update({ id: gone.id, active: false });

        const figures = statsHandlers.overview(range);

        expect(figures.branches).toEqual([
            expect.objectContaining({
                branchId: maadi?.id,
                expenses: 700_000,
                profit: -700_000,
                workingDays: 0,
            }),
        ]);
        expect(figures.clinicWideExpenses).toBe(100_000);
        expect(figures.profit).toBe(-800_000);
        expect(statsHandlers.overview({ ...range, from: '2001-05-02' }).expenses).toBe(0);
    });

    it('lets a deleted category’s name be used again, and keeps it on old bills', () => {
        const rent = expenseHandlers.createCategory({ name: 'Cleaning' });
        const bill = expenseHandlers.create({ categoryId: rent.id, month: '2001-05', amount: 1_000 });
        expenseHandlers.updateCategory({ id: rent.id, active: false });

        const again = expenseHandlers.createCategory({ name: 'cleaning' });
        expect(again.id).not.toBe(rent.id);
        expect(() => expenseHandlers.createCategory({ name: 'CLEANING' })).toThrow(DemoError);
        expect(expenseHandlers.list({ month: '2001-05' })[0]).toMatchObject({
            id: bill.id,
            categoryName: 'Cleaning',
        });
    });

    it('seeds this month’s bills, for a branch and for the whole clinic, so the Cost card is never empty', () => {
        const bills = expenseHandlers.list({ month: todayKey().slice(0, 7) });
        expect(bills.some((bill) => bill.branchId !== null)).toBe(true);
        expect(bills.some((bill) => bill.branchId === null)).toBe(true);
        expect(new Set(expenseHandlers.categories().map((category) => category.name)).size).toBeGreaterThan(
            1,
        );
    });

    it('adds no second Lab when the clinic already has its own', () => {
        const db = getDb();
        db.expenseCategories = [{ id: 'own-lab', name: 'lab', active: true }];
        expect(expenseHandlers.categories().map((row) => row.id)).toEqual(['own-lab']);
        db.expenseCategories = [{ id: 'own-lab', name: 'Lab', active: false }];
        expect(
            expenseHandlers
                .categories()
                .filter((row) => row.active)
                .map((row) => row.name),
        ).toEqual(['Lab']);
    });

    it('keeps expenses to whoever sees the stats', () => {
        for (const role of ['secretary', 'doctor'] as const) {
            const token = provisionDemo(role, null).token;
            for (const path of ['expense.list', 'expense.create', 'expense.categories']) {
                expect(() => accessModule.admit(path, token)).toThrow(DemoError);
            }
        }
    });
});

describe('patient branches and list filters', () => {
    it('gives every seeded patient who visited the branch of their latest visit', () => {
        const db = getDb();
        const visited = db.patients.filter((row) =>
            db.appointments.some(
                (appointment) =>
                    appointment.patientId === row.id &&
                    db.visits.some((visit) => visit.appointmentId === appointment.id),
            ),
        );
        expect(visited.length).toBeGreaterThan(0);
        for (const row of visited) expect(row.branchId).not.toBeNull();
    });

    it('books a new patient into the booking branch and filters by it', () => {
        const [main, second] = branchHandlers.list({ includeInactive: false });
        if (!main || !second) throw new Error('the demo seeds two branches');

        const booked = appointmentHandlers.create({
            patient: { kind: 'new', name: 'Branch Filter', phone: '01055550001', birthDate: '1990-01-01' },
            branchId: second.id,
            startsAt: new Date(instantAt(today(), 23 * 60)).toISOString(),
            offsetMinutes: offsetMinutes(),
        });

        const patient = patientHandlers.byId({ id: booked.patientId }).patient;
        expect(patient.branchId).toBe(second.id);

        const inSecond = patientHandlers.recent({
            order: 'newest',
            limit: 100,
            offset: 0,
            branchId: second.id,
        });
        expect(inSecond.patients.every((row) => row.branchId === second.id)).toBe(true);
        expect(inSecond.patients.some((row) => row.id === booked.patientId)).toBe(true);

        const searched = patientHandlers.search({
            q: 'Branch Filter',
            limit: 25,
            offset: 0,
            branchId: main.id,
        });
        expect(searched).toEqual([]);

        patientHandlers.update({ id: booked.patientId, branchId: null });
        const unplaced = patientHandlers.recent({ order: 'newest', limit: 100, offset: 0, branchId: null });
        expect(unplaced.patients.map((row) => row.id)).toContain(booked.patientId);
    });

    it('refuses to book a new patient into a branch that does not exist', () => {
        expect(() =>
            appointmentHandlers.create({
                patient: { kind: 'new', name: 'Nowhere', phone: '01055550002', birthDate: '1990-01-01' },
                branchId: '0192f000-0000-7000-8000-00000000dead',
                startsAt: new Date(instantAt(today(), 23 * 60)).toISOString(),
                offsetMinutes: offsetMinutes(),
            }),
        ).toThrow();
        expect(getDb().patients.some((row) => row.name === 'Nowhere')).toBe(false);
    });

    it('breaks a tie on the appointment time by the later check-in', async () => {
        const { backfillPatientBranches } = await import('./db');
        const db = getDb();
        const [main, second] = db.branches;
        const patient = db.patients[0];
        if (!main || !second || !patient) throw new Error('the demo seeds branches and patients');

        db.appointments = db.appointments.filter((row) => row.patientId !== patient.id);
        const at = new Date('2026-05-01T09:00:00.000Z');
        for (const [index, branch] of [second, main].entries()) {
            const appointmentId = `0192f000-0000-7000-8000-00000000000${index}`;
            db.appointments.push({
                ...(db.appointments[0] as (typeof db.appointments)[number]),
                id: appointmentId,
                patientId: patient.id,
                branchId: branch.id,
                startsAt: at,
                isOpeningBalance: false,
                dateUnknown: false,
            });
            db.visits.push({
                ...(db.visits[0] as (typeof db.visits)[number]),
                id: `0192f000-0000-7000-8000-00000000010${index}`,
                appointmentId,
                checkedInAt: new Date(at.getTime() + index * 60_000),
            });
        }
        patient.branchId = null;

        backfillPatientBranches(db);

        expect(patient.branchId as string | null).toBe(main.id);
    });

    it('filters by a procedure the patient had or has planned', () => {
        const db = getDb();
        const line = db.visitProcedures[0];
        if (!line) throw new Error('the demo seeds performed procedures');

        const found = patientHandlers.recent({
            order: 'newest',
            limit: 100,
            offset: 0,
            procedureId: line.procedureId,
        });
        const visit = db.visits.find((row) => row.id === line.visitId);
        const owner = db.appointments.find((row) => row.id === visit?.appointmentId)?.patientId;
        if (!owner) throw new Error('the procedure belongs to a seeded visit');
        expect(found.patients.map((row) => row.id)).toContain(owner);
        expect(found.total).toBe(found.patients.length);
        expect(found.total).toBeLessThan(db.patients.length);
    });
});
