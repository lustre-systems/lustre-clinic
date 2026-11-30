import { beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { ERROR_CODE } from '@lustre/shared';
import { db } from '../src/db/index.ts';
import { appointmentService } from '../src/modules/appointment/appointment.service.ts';
import { branchService } from '../src/modules/branch/branch.service.ts';
import { backfillPatientBranches, patientService } from '../src/modules/patient/patient.service.ts';
import { procedureHistoryService } from '../src/modules/procedure/procedure.history.ts';
import { setupDatabase, sql, truncateAll } from './helpers/db.ts';
import { type Clinic, expectAppError, clinic as fixtures, slot } from './helpers/factories.ts';

let clinic: Clinic;
let second: string;

beforeAll(setupDatabase);

beforeEach(async () => {
    await truncateAll();
    clinic = await fixtures();
    second = (await branchService.create({ name: 'Second' })).id;
});

async function register(name: string, phone: string, branchId?: string | null) {
    return patientService.create({ name, phone, birthDate: '1990-01-01', custom: {}, branchId });
}

async function visit(patientId: string, branchId: string, performedOn: string, procedureId?: string) {
    await procedureHistoryService.addOldVisit({
        patientId,
        performedOn,
        offsetMinutes: 0,
        branchId,
        procedures: [{ procedureId: procedureId ?? clinic.checkup.id, quantity: 1 }],
    });
}

async function branchOf(patientId: string): Promise<string | null> {
    return (await patientService.byId(patientId)).patient.branchId;
}

describe('patient branch', () => {
    test('is set on registration and can be changed or cleared', async () => {
        const patient = await register('Branch Owner', '01011110001', clinic.branch.id);
        expect(patient.branchId).toBe(clinic.branch.id);

        const moved = await patientService.update({ id: patient.id, branchId: second });
        expect(moved.branchId).toBe(second);

        const untouched = await patientService.update({ id: patient.id, name: 'Renamed' });
        expect(untouched.branchId).toBe(second);

        const cleared = await patientService.update({ id: patient.id, branchId: null });
        expect(cleared.branchId).toBeNull();
    });

    test('refuses a branch that does not exist', async () => {
        await expectAppError(ERROR_CODE.NOT_FOUND, () =>
            register('Nowhere', '01011110002', Bun.randomUUIDv7()),
        );
        await expectAppError(ERROR_CODE.NOT_FOUND, () =>
            patientService.update({ id: clinic.patient.id, branchId: Bun.randomUUIDv7() }),
        );
    });

    test('a patient registered while booking takes the booking branch', async () => {
        const appointment = await appointmentService.create({
            patient: { kind: 'new', name: 'Booked In', phone: '01011110003', birthDate: '1990-01-01' },
            branchId: second,
            startsAt: slot(),
            offsetMinutes: 0,
        });

        expect(await branchOf(appointment.patientId)).toBe(second);
    });
});

describe('backfilling patient branches', () => {
    test('takes the branch of the latest visit, ignoring the opening balance', async () => {
        const moved = await register('Moved', '01022220001');
        await visit(moved.id, clinic.branch.id, '2026-01-10');
        await visit(moved.id, second, '2026-03-10');
        await visit(moved.id, clinic.branch.id, '2026-02-10');

        const carried = await patientService.create({
            name: 'Carried Over',
            phone: '01022220002',
            birthDate: '1990-01-01',
            custom: {},
            old: { ref: 'AB12', openingBalance: 10_000 },
        });
        await visit(carried.id, second, '2025-12-01');

        const never = await register('Never Came', '01022220003');

        await sql`UPDATE patients SET branch_id = NULL`;
        await backfillPatientBranches(db);

        expect(await branchOf(moved.id)).toBe(second);
        expect(await branchOf(carried.id)).toBe(second);
        expect(await branchOf(never.id)).toBeNull();
    });

    test('falls back to the latest booking, preferring one that was kept', async () => {
        const booked = await register('Booked Only', '01022220005');
        await appointmentService.create({
            patient: { kind: 'existing', patientId: booked.id },
            branchId: second,
            startsAt: slot(),
            offsetMinutes: 0,
        });

        const cancelledLater = await register('Cancelled Later', '01022220006');
        await appointmentService.create({
            patient: { kind: 'existing', patientId: cancelledLater.id },
            branchId: second,
            startsAt: slot(30),
            offsetMinutes: 0,
        });
        const later = await appointmentService.create({
            patient: { kind: 'existing', patientId: cancelledLater.id },
            branchId: clinic.branch.id,
            startsAt: slot(24 * 60),
            offsetMinutes: 0,
        });
        await sql`UPDATE appointments SET status = 'cancelled' WHERE id = ${later.id}`;

        const visitedToo = await register('Visited Too', '01022220007');
        await visit(visitedToo.id, clinic.branch.id, '2026-01-10');
        await appointmentService.create({
            patient: { kind: 'existing', patientId: visitedToo.id },
            branchId: second,
            startsAt: slot(60),
            offsetMinutes: 0,
        });

        await sql`UPDATE patients SET branch_id = NULL`;
        await backfillPatientBranches(db);

        expect(await branchOf(booked.id)).toBe(second);
        expect(await branchOf(cancelledLater.id)).toBe(second);
        expect(await branchOf(visitedToo.id)).toBe(clinic.branch.id);
    });

    test('leaves a branch already set alone', async () => {
        const patient = await register('Kept', '01022220004', clinic.branch.id);
        await visit(patient.id, second, '2026-03-10');

        await backfillPatientBranches(db);

        expect(await branchOf(patient.id)).toBe(clinic.branch.id);
    });
});

describe('filtering the patient list', () => {
    test('by branch, by no branch and by procedure, with the search and the total', async () => {
        const mainPatient = await register('Filter Main', '01033330001', clinic.branch.id);
        const secondPatient = await register('Filter Second', '01033330002', second);
        const unplaced = await register('Filter Nowhere', '01033330003', null);

        await visit(secondPatient.id, second, '2026-03-10', clinic.rootCanal.id);
        await appointmentService.create({
            patient: { kind: 'existing', patientId: mainPatient.id },
            branchId: clinic.branch.id,
            startsAt: slot(),
            offsetMinutes: 0,
            procedures: [{ procedureId: clinic.rootCanal.id, quantity: 1 }],
        });
        await visit(unplaced.id, clinic.branch.id, '2026-03-11', clinic.xray.id);

        const ids = (rows: { id: string }[]) => rows.map((row) => row.id).sort();

        const inSecond = await patientService.recent({ limit: 50, branchId: second });
        expect(ids(inSecond.patients)).toEqual([secondPatient.id]);
        expect(inSecond.total).toBe(1);

        const nowhere = await patientService.recent({ limit: 50, branchId: null });
        expect(ids(nowhere.patients)).toEqual(ids([clinic.patient, unplaced]));

        const rootCanal = await patientService.recent({ limit: 50, procedureId: clinic.rootCanal.id });
        expect(ids(rootCanal.patients)).toEqual(ids([mainPatient, secondPatient]));
        expect(rootCanal.total).toBe(2);

        const both = await patientService.recent({
            limit: 50,
            procedureId: clinic.rootCanal.id,
            branchId: clinic.branch.id,
        });
        expect(ids(both.patients)).toEqual([mainPatient.id]);

        const searched = await patientService.search({ q: 'Filter', limit: 50, branchId: clinic.branch.id });
        expect(ids(searched)).toEqual([mainPatient.id]);

        const searchedByProcedure = await patientService.search({
            q: 'Filter',
            limit: 50,
            procedureId: clinic.xray.id,
        });
        expect(ids(searchedByProcedure)).toEqual([unplaced.id]);

        const everyone = await patientService.recent({ limit: 50 });
        expect(everyone.total).toBe(4);
    });

    test('a parent procedure matches patients who had any of its children', async () => {
        const { procedureService } = await import('../src/modules/procedure/procedure.service.ts');
        const fillings = await procedureService.create({
            name: 'Fillings',
            defaultPrice: 0,
            hasQuantity: false,
            isToothSpecific: false,
            isCheckup: false,
            sortOrder: 9,
        });
        const composite = await procedureService.create({
            name: 'Composite',
            parentId: fillings.id,
            defaultPrice: 50_000,
            hasQuantity: false,
            isToothSpecific: false,
            isCheckup: false,
            sortOrder: 10,
        });
        const patient = await register('Filled', '01033330004');
        await visit(patient.id, clinic.branch.id, '2026-03-10', composite.id);

        const found = await patientService.recent({ limit: 50, procedureId: fillings.id });
        expect(found.patients.map((row) => row.id)).toEqual([patient.id]);
    });
});
