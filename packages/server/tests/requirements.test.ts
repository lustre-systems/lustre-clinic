import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { ERROR_CODE, grantCodeOf, type Role, WS_EVENT } from '@lustre/shared';
import { eq } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import { appointments, patientRequirements } from '../src/db/schema.ts';
import { appointmentService } from '../src/modules/appointment/appointment.service.ts';
import { deviceService } from '../src/modules/device/device.service.ts';
import { patientService } from '../src/modules/patient/patient.service.ts';
import { procedureService } from '../src/modules/procedure/procedure.service.ts';
import type { RequirementChoice } from '../src/modules/requirement/requirement.schema.ts';
import { requirementService } from '../src/modules/requirement/requirement.service.ts';
import { settingsService } from '../src/modules/settings/settings.service.ts';
import { visitService } from '../src/modules/visit/visit.service.ts';
import { setupDatabase, sql, truncateAll } from './helpers/db.ts';
import { type Clinic, clinic, expectAppError, slot, todaySlot } from './helpers/factories.ts';
import { captureWsEvents, expectTrpcError, startTestServer, type TestServer } from './helpers/trpc.ts';

const DAY = 24 * 60;

let api: TestServer;
let fixtures: Clinic;

beforeAll(async () => {
    await setupDatabase();
    api = startTestServer();
});

beforeEach(async () => {
    await truncateAll();
    fixtures = await clinic();
});

afterAll(() => {
    api.stop();
});

function named(...names: string[]): RequirementChoice[] {
    return names.map((name) => ({ name }));
}

async function needs(procedureId: string, ...names: string[]) {
    await procedureService.update({ id: procedureId, requirements: named(...names) });
}

async function book(procedureIds: string[], startsAt = slot(), by: string | null = 'Front desk') {
    const input = {
        patient: { kind: 'existing' as const, patientId: fixtures.patient.id },
        branchId: fixtures.branch.id,
        startsAt,
        procedures: procedureIds.map((procedureId) => ({ procedureId, quantity: 1 })),
        offsetMinutes: 0,
    };
    return appointmentService.create(input, by);
}

async function rebook(id: string, procedureIds: string[]) {
    const procedures = procedureIds.map((procedureId) => ({ procedureId, quantity: 1 }));
    return appointmentService.update({ id, procedures });
}

function onRecord() {
    return requirementService.byPatient(fixtures.patient.id);
}

async function summary() {
    const rows = await onRecord();
    return rows.map((row) => `${row.name} ${row.status}`);
}

async function idOf(name: string) {
    const rows = await onRecord();
    const row = rows.find((candidate) => candidate.name === name);
    if (!row) throw new Error(`nothing called ${name}`);
    return row.id;
}

async function warnedOn(appointmentId: string) {
    const appointment = await appointmentService.byId(appointmentId);
    return appointment.requirements.filter((row) => row.status !== 'done').map((row) => row.name);
}

describe('the migration', () => {
    test('gives a clinic that was already running the default message', async () => {
        await sql`INSERT INTO settings (id, clinic_name, reminder_template) VALUES (1, 'Nile', 'x')
                  ON CONFLICT (id) DO UPDATE SET clinic_name = 'Nile'`;
        const settings = await settingsService.get();
        expect(settings.requirementTemplate).toContain('{{requirements}}');
    });

    test('refuses a status that is not one of the three', async () => {
        await requirementService.add({ patientId: fixtures.patient.id, requirements: named('HbA1c') });
        const refused = await sql`UPDATE patient_requirements SET status = 'lost'`.then(
            () => null,
            (err: unknown) => String(err),
        );
        expect(refused).toContain('patient_requirements_status_valid');
    });
});

describe('what a procedure needs', () => {
    test('shows on the procedure, in order, for every phone', async () => {
        await needs(fixtures.rootCanal.id, 'Vitamin D', 'CBCT');

        const tree = await procedureService.tree({ includeInactive: false }, 'secretary');
        const rootCanal = tree.find((node) => node.id === fixtures.rootCanal.id);
        expect(rootCanal?.requirements.map((row) => row.name)).toEqual(['Vitamin D', 'CBCT']);
    });

    test('an edit from a phone that does not know about them leaves them alone', async () => {
        await needs(fixtures.rootCanal.id, 'Vitamin D');
        await procedureService.update({ id: fixtures.rootCanal.id, defaultPrice: 100 });

        const [name] = await requirementService.names();
        expect(name?.procedures).toEqual(['Root canal']);
    });

    test('one name is one row however it is typed', async () => {
        await needs(fixtures.rootCanal.id, 'Vitamin D');
        await needs(fixtures.xray.id, 'vitamin d');

        const names = await requirementService.names();
        expect(names.map((row) => row.name)).toEqual(['Vitamin D']);
        expect(names[0]?.procedures).toEqual(['Root canal', 'X-ray']);
    });

    test('a name turned off is not added any more, and comes back when it is on again', async () => {
        await needs(fixtures.rootCanal.id, 'Vitamin D', 'CBCT');
        const [vitamin] = await requirementService.names();
        if (!vitamin) throw new Error('expected a name');

        await requirementService.setNameActive(vitamin.id, false);
        const cbct = (await requirementService.names()).find((row) => row.name === 'CBCT');
        await procedureService.update({ id: fixtures.rootCanal.id, requirements: [{ id: cbct?.id ?? '' }] });
        await book([fixtures.rootCanal.id]);
        expect(await summary()).toEqual(['CBCT pending']);

        await requirementService.setNameActive(vitamin.id, true);
        const [again] = await requirementService.names();
        expect(again?.procedures).toEqual(['Root canal']);
    });

    test('names that are off keep their places while the others are saved', async () => {
        await needs(fixtures.rootCanal.id, 'A', 'B', 'C', 'D');
        const names = await requirementService.names();
        const off = names.filter((name) => ['B', 'C'].includes(name.name));
        for (const name of off) await requirementService.setNameActive(name.id, false);
        await needs(fixtures.rootCanal.id, 'A', 'D');
        for (const name of off) await requirementService.setNameActive(name.id, true);

        const tree = await procedureService.tree({ includeInactive: false }, 'doctor');
        const rootCanal = tree.find((node) => node.id === fixtures.rootCanal.id);
        expect(rootCanal?.requirements.map((row) => row.name)).toEqual(['A', 'B', 'C', 'D']);
    });

    test('changing the list does not touch a patient who already has it', async () => {
        await needs(fixtures.rootCanal.id, 'Vitamin D');
        await book([fixtures.rootCanal.id]);
        await needs(fixtures.rootCanal.id, 'CBCT');
        expect(await summary()).toEqual(['Vitamin D pending']);
    });
});

describe('booking', () => {
    test('adds what the procedure needs as Pending, with who booked it', async () => {
        await needs(fixtures.rootCanal.id, 'Vitamin D', 'CBCT');
        const appointment = await book([fixtures.rootCanal.id]);

        const rows = await onRecord();
        expect(rows.map((row) => [row.name, row.status, row.addedBy, row.procedureName])).toEqual([
            ['Vitamin D', 'pending', 'Front desk', 'Root canal'],
            ['CBCT', 'pending', 'Front desk', 'Root canal'],
        ]);
        expect(rows[0]?.visit?.id).toBe(appointment.id);
        const [onTheDay] = await appointmentService.byDate({ date: slot().slice(0, 10), offsetMinutes: 0 });
        expect(onTheDay?.requirements.map((row) => row.name)).toEqual(['Vitamin D', 'CBCT']);
    });

    test('a walk-in gets them too', async () => {
        await needs(fixtures.xray.id, 'Consent form');
        const { appointment } = await appointmentService.walkIn({
            patient: { kind: 'existing', patientId: fixtures.patient.id },
            branchId: fixtures.branch.id,
            procedures: [{ procedureId: fixtures.xray.id, quantity: 1 }],
            offsetMinutes: 0,
        });
        expect(await warnedOn(appointment.id)).toEqual(['Consent form']);
    });

    test('two procedures that need the same thing ask for it once', async () => {
        await needs(fixtures.rootCanal.id, 'Vitamin D');
        await needs(fixtures.xray.id, 'Vitamin D', 'Consent form');
        await book([fixtures.rootCanal.id, fixtures.xray.id]);
        expect(await summary()).toEqual(['Vitamin D pending', 'Consent form pending']);
    });

    test('the same procedure booked twice shares what is open, and both visits warn', async () => {
        await needs(fixtures.rootCanal.id, 'Vitamin D');
        const first = await book([fixtures.rootCanal.id]);
        const second = await book([fixtures.rootCanal.id], slot(DAY));

        expect(await summary()).toEqual(['Vitamin D pending']);
        expect(await warnedOn(first.id)).toEqual(['Vitamin D']);
        expect(await warnedOn(second.id)).toEqual(['Vitamin D']);
    });

    test('booked again after it was done, it is needed again', async () => {
        await needs(fixtures.rootCanal.id, 'Vitamin D');
        const first = await book([fixtures.rootCanal.id]);
        await requirementService.markDone({ ids: [await idOf('Vitamin D')] });
        const second = await book([fixtures.rootCanal.id], slot(DAY));

        expect(await summary()).toEqual(['Vitamin D done', 'Vitamin D pending']);
        expect(await warnedOn(first.id)).toEqual([]);
        expect(await warnedOn(second.id)).toEqual(['Vitamin D']);
    });

    test('two phones booking the same patient at once add it once', async () => {
        await needs(fixtures.rootCanal.id, 'Vitamin D');
        await Promise.all([
            book([fixtures.rootCanal.id]),
            book([fixtures.rootCanal.id], slot(DAY)),
            book([fixtures.rootCanal.id], slot(2 * DAY)),
        ]);
        expect(await summary()).toEqual(['Vitamin D pending']);
    });
});

describe('changing a booking', () => {
    test('added work brings its requirements, and an unchanged one does not ask again', async () => {
        await needs(fixtures.rootCanal.id, 'Vitamin D');
        await needs(fixtures.xray.id, 'Consent form');
        const appointment = await book([fixtures.rootCanal.id]);
        await requirementService.markDone({ ids: [await idOf('Vitamin D')] });

        await rebook(appointment.id, [fixtures.rootCanal.id, fixtures.xray.id]);
        expect(await summary()).toEqual(['Vitamin D done', 'Consent form pending']);
    });

    test('removed work takes its Pending ones and leaves the rest', async () => {
        await needs(fixtures.rootCanal.id, 'Vitamin D', 'CBCT', 'Consent form');
        const appointment = await book([fixtures.rootCanal.id]);
        await requirementService.markRequested({ ids: [await idOf('CBCT')], via: 'whatsapp' });
        await requirementService.markDone({ ids: [await idOf('Consent form')] });

        await rebook(appointment.id, [fixtures.xray.id]);
        expect(await summary()).toEqual(['CBCT requested', 'Consent form done']);
        expect(await warnedOn(appointment.id)).toEqual([]);
    });

    test('what the remaining work also needs stays', async () => {
        await needs(fixtures.rootCanal.id, 'Vitamin D');
        await needs(fixtures.xray.id, 'Vitamin D');
        const appointment = await book([fixtures.rootCanal.id, fixtures.xray.id]);
        await rebook(appointment.id, [fixtures.xray.id]);

        const rows = await onRecord();
        expect(rows.map((row) => [row.name, row.procedureName])).toEqual([['Vitamin D', 'X-ray']]);
    });

    test('work swapped for other work that needs the same thing keeps what was told or done', async () => {
        await needs(fixtures.rootCanal.id, 'Vitamin D', 'CBCT');
        await needs(fixtures.xray.id, 'Vitamin D', 'CBCT');
        const booked = await book([fixtures.rootCanal.id]);
        await requirementService.markRequested({ ids: [await idOf('Vitamin D')], via: 'in_person' });
        await requirementService.markDone({ ids: [await idOf('CBCT')] }, 'Dr. Nour');

        await rebook(booked.id, [fixtures.xray.id]);

        expect(await summary()).toEqual(['Vitamin D requested', 'CBCT done']);
        expect(await warnedOn(booked.id)).toEqual(['Vitamin D']);
    });

    test('moving it to another day changes nothing but the date', async () => {
        await needs(fixtures.rootCanal.id, 'Vitamin D');
        const appointment = await book([fixtures.rootCanal.id]);
        const startsAt = slot(3 * DAY);
        await appointmentService.update({ id: appointment.id, startsAt });

        const [row] = await onRecord();
        expect(row?.status).toBe('pending');
        expect(row?.visit?.startsAt.toISOString()).toBe(startsAt);
    });
});

describe('a visit that does not happen', () => {
    test('cancelling drops Pending and keeps Requested and Done', async () => {
        await needs(fixtures.rootCanal.id, 'Vitamin D', 'CBCT', 'Consent form');
        const appointment = await book([fixtures.rootCanal.id]);
        await requirementService.markRequested({ ids: [await idOf('CBCT')], via: 'whatsapp' });
        await requirementService.markDone({ ids: [await idOf('Consent form')] });
        await appointmentService.cancel(appointment.id);

        expect(await summary()).toEqual(['CBCT requested', 'Consent form done']);
        const [group] = await requirementService.followUp();
        expect(group?.visit).toBeNull();
        expect(group?.items.map((item) => item.name)).toEqual(['CBCT']);
    });

    test('a no-show does the same', async () => {
        await needs(fixtures.rootCanal.id, 'Vitamin D', 'CBCT');
        const appointment = await book([fixtures.rootCanal.id]);
        await requirementService.markRequested({ ids: [await idOf('CBCT')], via: 'in_person' });
        await appointmentService.update({ id: appointment.id, status: 'no_show' });
        expect(await summary()).toEqual(['CBCT requested']);
    });

    test('one another booking still needs moves to it', async () => {
        await needs(fixtures.rootCanal.id, 'Vitamin D');
        const first = await book([fixtures.rootCanal.id]);
        const second = await book([fixtures.rootCanal.id], slot(DAY));
        await appointmentService.cancel(first.id);

        const [row] = await onRecord();
        expect(row?.status).toBe('pending');
        expect(row?.visit?.id).toBe(second.id);
    });

    test('booking again takes over what was requested instead of asking twice', async () => {
        await needs(fixtures.rootCanal.id, 'Vitamin D', 'CBCT');
        const first = await book([fixtures.rootCanal.id]);
        await requirementService.markRequested({ ids: [await idOf('CBCT')], via: 'whatsapp' });
        await appointmentService.cancel(first.id);
        const second = await book([fixtures.rootCanal.id], slot(DAY));

        expect((await summary()).sort()).toEqual(['CBCT requested', 'Vitamin D pending']);
        expect((await warnedOn(second.id)).sort()).toEqual(['CBCT', 'Vitamin D']);
    });

    test('what was added by hand is not part of the visit, so it stays', async () => {
        const appointment = await book([]);
        await requirementService.add({ patientId: fixtures.patient.id, requirements: named('HbA1c') });
        await appointmentService.cancel(appointment.id);
        expect(await summary()).toEqual(['HbA1c pending']);
    });
});

describe('added by hand', () => {
    test('warns on the next visit only, whatever it is for, until it is done', async () => {
        await requirementService.add(
            { patientId: fixtures.patient.id, requirements: named('HbA1c') },
            'Dr. Nour',
        );
        const later = await book([fixtures.xray.id], slot(DAY));
        const sooner = await book([fixtures.checkup.id]);
        expect(await warnedOn(sooner.id)).toEqual(['HbA1c']);
        expect(await warnedOn(later.id)).toEqual([]);

        await appointmentService.cancel(sooner.id);
        expect(await warnedOn(later.id)).toEqual(['HbA1c']);

        await requirementService.markDone({ ids: [await idOf('HbA1c')], note: '5.4' }, 'Front desk');
        expect(await warnedOn(later.id)).toEqual([]);
        const [row] = await onRecord();
        expect([row?.addedBy, row?.doneBy, row?.note]).toEqual(['Dr. Nour', 'Front desk', '5.4']);
    });

    test('carries on to the visit after when a visit goes by without it', async () => {
        await requirementService.add({ patientId: fixtures.patient.id, requirements: named('HbA1c') });
        const today = await book([fixtures.checkup.id], todaySlot());
        const next = await book([fixtures.checkup.id]);
        const visit = await visitService.checkIn({ appointmentId: today.id });
        expect(await warnedOn(today.id)).toEqual(['HbA1c']);

        await visitService.checkOut({
            visitId: visit.id,
            chargedTotal: 0,
            method: 'cash',
            offsetMinutes: 0,
        });
        expect(await warnedOn(next.id)).toEqual(['HbA1c']);
    });

    test('a name still open is not added twice', async () => {
        const input = { patientId: fixtures.patient.id, requirements: named('HbA1c') };
        await requirementService.add(input);
        await requirementService.add(input);
        expect(await summary()).toEqual(['HbA1c pending']);
    });

    test('an Arabic name is kept as it was typed', async () => {
        await requirementService.add({
            patientId: fixtures.patient.id,
            requirements: named('تحليل سكر تراكمي'),
        });
        expect(await summary()).toEqual(['تحليل سكر تراكمي pending']);
    });

    test('a patient who is not there is refused', async () => {
        await expectAppError(ERROR_CODE.NOT_FOUND, () =>
            requirementService.add({ patientId: Bun.randomUUIDv7(), requirements: named('HbA1c') }),
        );
    });
});

describe('planned as the next procedure', () => {
    async function visitToday() {
        const appointment = await book([fixtures.checkup.id], todaySlot());
        return visitService.checkIn({ appointmentId: appointment.id });
    }

    async function plan(visitId: string, procedureIds: string[]) {
        const input = {
            visitId,
            procedures: [{ procedureId: fixtures.checkup.id, quantity: 1 }],
            nextProcedures: procedureIds.map((procedureId) => ({ procedureId, tooth: null })),
        };
        return visitService.setProcedures(input, 'admin', 'Dr. Nour');
    }

    test('is needed before anything is booked, and the booking takes it over', async () => {
        await needs(fixtures.rootCanal.id, 'Vitamin D', 'CBCT');
        const visit = await visitToday();
        await plan(visit.id, [fixtures.rootCanal.id]);

        const [unbooked] = await requirementService.followUp();
        expect(unbooked?.visit).toBeNull();
        expect(unbooked?.procedures).toEqual(['Root canal']);
        await requirementService.markDone({ ids: [await idOf('CBCT')] });

        const appointment = await book([fixtures.rootCanal.id]);
        expect(await summary()).toEqual(['Vitamin D pending', 'CBCT done']);
        const booked = await appointmentService.byId(appointment.id);
        expect(booked.requirements.map((row) => row.name)).toEqual(['Vitamin D', 'CBCT']);
    });

    test('goes straight onto a booking that is already coming up', async () => {
        await needs(fixtures.rootCanal.id, 'Vitamin D');
        const upcoming = await book([fixtures.xray.id]);
        const visit = await visitToday();
        await plan(visit.id, [fixtures.rootCanal.id]);
        expect(await warnedOn(upcoming.id)).toEqual(['Vitamin D']);
    });

    test('changing the plan drops what was only for it', async () => {
        await needs(fixtures.rootCanal.id, 'Vitamin D');
        const visit = await visitToday();
        await plan(visit.id, [fixtures.rootCanal.id]);
        await plan(visit.id, []);
        expect(await summary()).toEqual([]);
    });

    test('deleting the visit takes its unbooked plan with it', async () => {
        await needs(fixtures.rootCanal.id, 'Vitamin D');
        const visit = await visitToday();
        await plan(visit.id, [fixtures.rootCanal.id]);
        await visitService.delete({ visitId: visit.id, offsetMinutes: 0 });
        expect(await summary()).toEqual([]);
    });
});

describe('once the procedure has been done', () => {
    async function finished(procedures: string[]) {
        await needs(fixtures.rootCanal.id, 'Vitamin D');
        const appointment = await book([fixtures.rootCanal.id], todaySlot());
        const visit = await visitService.checkIn({ appointmentId: appointment.id });
        await visitService.setProcedures({
            visitId: visit.id,
            procedures: procedures.map((procedureId) => ({ procedureId, quantity: 1 })),
        });
        await visitService.checkOut({ visitId: visit.id, chargedTotal: 0, method: 'cash', offsetMinutes: 0 });
    }

    test('nothing is left to follow up, and the record keeps it', async () => {
        await finished([fixtures.rootCanal.id]);
        expect(await requirementService.followUp()).toEqual([]);
        const [row] = await onRecord();
        expect([row?.status, row?.current]).toEqual(['pending', false]);
    });

    test('a visit that did something else leaves it to follow up', async () => {
        await finished([fixtures.checkup.id]);
        const [group] = await requirementService.followUp();
        expect(group?.items.map((item) => item.name)).toEqual(['Vitamin D']);
        expect(group?.visit).toBeNull();
    });

    test('booking the procedure again asks again', async () => {
        await finished([fixtures.rootCanal.id]);
        const next = await book([fixtures.rootCanal.id]);
        const rows = await onRecord();
        expect(rows.map((row) => row.current)).toEqual([false, true]);
        expect(await warnedOn(next.id)).toEqual(['Vitamin D']);
    });
});

describe('the three states', () => {
    beforeEach(async () => {
        await requirementService.add({ patientId: fixtures.patient.id, requirements: named('HbA1c') });
    });

    test('telling the patient records when, how and by whom, once', async () => {
        const id = await idOf('HbA1c');
        await requirementService.markRequested({ ids: [id], via: 'whatsapp' }, 'Front desk');
        await requirementService.markRequested({ ids: [id], via: 'in_person' }, 'Someone else');

        const [row] = await onRecord();
        expect([row?.status, row?.requestedBy, row?.requestedVia]).toEqual([
            'requested',
            'Front desk',
            'whatsapp',
        ]);
        expect(row?.requestedAt).toBeInstanceOf(Date);
    });

    test('undo puts back exactly what was there', async () => {
        const id = await idOf('HbA1c');
        await requirementService.markDone({ ids: [id] });
        await requirementService.undoDone([id]);
        expect(await summary()).toEqual(['HbA1c pending']);

        await requirementService.markRequested({ ids: [id], via: 'whatsapp' });
        await requirementService.markDone({ ids: [id] });
        await requirementService.undoDone([id]);
        expect(await summary()).toEqual(['HbA1c requested']);

        await requirementService.undoRequested([id]);
        const [row] = await onRecord();
        expect([row?.status, row?.requestedAt, row?.requestedVia]).toEqual(['pending', null, null]);
    });

    test('marking a done one again changes its note and not who did it', async () => {
        const id = await idOf('HbA1c');
        await requirementService.markDone({ ids: [id], note: 'normal' }, 'Front desk');
        await requirementService.markDone({ ids: [id], note: '5.4' }, 'Dr. Nour');
        const [row] = await onRecord();
        expect([row?.note, row?.doneBy]).toEqual(['5.4', 'Front desk']);
    });

    test('two phones marking it done at once keep the note', async () => {
        const id = await idOf('HbA1c');
        await Promise.all([
            requirementService.markDone({ ids: [id], note: '5.4' }, 'Dr. Nour'),
            requirementService.markDone({ ids: [id] }, 'Front desk'),
        ]);
        const [row] = await onRecord();
        expect(row).toMatchObject({ status: 'done', note: '5.4' });
    });

    test('a removed one leaves the list, and the row keeps who and when', async () => {
        const id = await idOf('HbA1c');
        await requirementService.remove(id, 'Front desk');
        await requirementService.markDone({ ids: [id] });
        expect(await onRecord()).toEqual([]);

        const [row] = await db.select().from(patientRequirements).where(eq(patientRequirements.id, id));
        expect([row?.status, row?.removedBy]).toEqual(['pending', 'Front desk']);
        expect(row?.removedAt).toBeInstanceOf(Date);
    });

    test('a done one stays', async () => {
        const id = await idOf('HbA1c');
        await requirementService.markDone({ ids: [id] });
        await expectAppError(ERROR_CODE.VALIDATION, () => requirementService.remove(id));
    });

    test('one removed from a booking does not come back when the booking is edited', async () => {
        await needs(fixtures.rootCanal.id, 'Vitamin D');
        const appointment = await book([fixtures.rootCanal.id]);
        await requirementService.remove(await idOf('Vitamin D'));
        await rebook(appointment.id, [fixtures.rootCanal.id, fixtures.xray.id]);
        expect(await warnedOn(appointment.id)).toEqual(['HbA1c']);
    });
});

describe('deleting the patient', () => {
    test('takes the requirements, and leaves the names', async () => {
        await needs(fixtures.rootCanal.id, 'Vitamin D');
        await book([fixtures.rootCanal.id]);
        await patientService.delete(fixtures.patient.id);

        expect(await db.select().from(patientRequirements)).toEqual([]);
        expect(await db.select().from(appointments)).toEqual([]);
        expect(await requirementService.names()).toHaveLength(1);
    });
});

describe('over the API', () => {
    async function phone(role: Role, label: string) {
        const grant = await deviceService.issue({ role, label }, null);
        const redeemed = await deviceService.redeem(grantCodeOf(grant.payload) ?? '');
        return api.clientAs(redeemed.token);
    }

    test('the desk and the doctor both update them, under the phone’s name', async () => {
        const desk = await phone('secretary', 'Front desk');
        const doctor = await phone('doctor', 'Dr. Nour');
        await doctor.requirement.add.mutate({
            patientId: fixtures.patient.id,
            requirements: [{ name: 'HbA1c' }],
        });
        const [added] = await desk.requirement.byPatient.query({ patientId: fixtures.patient.id });
        await desk.requirement.markDone.mutate({ ids: [added?.id ?? ''] });

        const [row] = await onRecord();
        expect([row?.addedBy, row?.doneBy]).toEqual(['Dr. Nour', 'Front desk']);
    });

    test('only a phone that can edit procedures sets defaults, names and the message', async () => {
        const desk = await phone('secretary', 'Front desk');
        await needs(fixtures.rootCanal.id, 'Vitamin D');
        const [name] = await desk.requirement.names.query();
        const refused = [
            () => desk.requirement.setNameActive.mutate({ id: name?.id ?? '', active: false }),
            () => desk.procedure.update.mutate({ id: fixtures.rootCanal.id, requirements: [] }),
            () => desk.settings.update.mutate({ requirementTemplate: 'x' }),
        ];
        for (const attempt of refused) await expectTrpcError(ERROR_CODE.ROLE_FORBIDDEN, 403, attempt);
    });

    test('every change is announced, and one that changed nothing is not', async () => {
        await requirementService.add({ patientId: fixtures.patient.id, requirements: named('HbA1c') });
        const id = await idOf('HbA1c');
        const { events } = await captureWsEvents(api.wsUrl, async () => {
            await api.client.requirement.markRequested.mutate({ ids: [id], via: 'whatsapp' });
            await api.client.requirement.markRequested.mutate({ ids: [id], via: 'whatsapp' });
        });
        expect(events).toEqual([{ event: WS_EVENT.REQUIREMENTS_UPDATED, id: fixtures.patient.id }]);
    });
});
