import { beforeEach, describe, expect, it } from 'bun:test';
import { addDays, dateKey, instantAt } from '@lustre/shared';
import { admit } from './access';
import { getDb, setDb } from './db';
import { appointmentHandlers } from './handlers/appointment';
import { provisionDemo } from './handlers/device';
import { patientHandlers } from './handlers/patient';
import { procedureHandlers } from './handlers/procedure';
import { requirementHandlers } from './handlers/requirement';
import { visitHandlers } from './handlers/visit';
import { freshLocalDb, parseLocal, serializeLocal } from './localFormat';
import { DemoError } from './rules';

const DESK = { token: null, deviceId: null, role: null, label: 'This phone' };

let branchId = '';
let patientId = '';
let implantId = '';
let checkupId = '';

function newProcedure(name: string, requirements: { name: string }[]) {
    return procedureHandlers.create({ name, defaultPrice: 100, requirements }).id;
}

beforeEach(() => {
    setDb(freshLocalDb());
    branchId = getDb().branches[0]?.id ?? '';
    implantId = newProcedure('Implant', [{ name: 'Vitamin D' }, { name: 'CBCT' }]);
    checkupId = newProcedure('Checkup', []);
    patientId = patientHandlers.create({
        name: 'Hoda Samir',
        phone: '01005550142',
        birthDate: '1980-01-01',
        custom: {},
    }).id;
});

function book(procedureId: string, daysAhead: number) {
    const day = addDays(dateKey(Date.now()), daysAhead);
    const startsAt = new Date(instantAt(day, 12 * 60)).toISOString();
    const input = {
        patient: { kind: 'existing' as const, patientId },
        branchId,
        startsAt,
        procedures: [{ procedureId, quantity: 1 }],
    };
    return appointmentHandlers.create(input, DESK);
}

function onRecord() {
    return requirementHandlers.byPatient({ patientId });
}

function summary() {
    return onRecord().map((row) => `${row.name} ${row.status}`);
}

function idOf(name: string) {
    return onRecord().find((row) => row.name === name)?.id ?? '';
}

describe('requirements on a clinic with no server', () => {
    it('go on the patient when the procedure is booked, by this phone', () => {
        const appointment = book(implantId, 1);
        expect(summary()).toEqual(['Vitamin D pending', 'CBCT pending']);
        expect(onRecord()[0]?.addedBy).toBe('This phone');
        const warned = appointmentHandlers.byId({ id: appointment.id }).requirements;
        expect(warned.map((row) => row.name)).toEqual(['Vitamin D', 'CBCT']);
    });

    it('move through the three states and back', () => {
        book(implantId, 1);
        const id = idOf('Vitamin D');
        requirementHandlers.markRequested({ ids: [id], via: 'whatsapp' }, DESK);
        requirementHandlers.markDone({ ids: [id], note: ' 32 ' }, DESK);
        expect(onRecord()[0]).toMatchObject({ status: 'done', note: '32', requestedVia: 'whatsapp' });
        requirementHandlers.undoDone({ ids: [id] });
        requirementHandlers.undoRequested({ ids: [id] });
        expect(summary()[0]).toBe('Vitamin D pending');
    });

    it('cancelling drops Pending, and keeps Requested and Done', () => {
        const appointment = book(implantId, 1);
        requirementHandlers.markRequested({ ids: [idOf('CBCT')], via: 'in_person' });
        appointmentHandlers.cancel({ id: appointment.id });
        expect(summary()).toEqual(['CBCT requested']);
        expect(requirementHandlers.followUp()[0]?.visit).toBeNull();
    });

    it('added by hand, warn on the next visit whatever it is for', () => {
        const appointment = book(checkupId, 1);
        requirementHandlers.add({ patientId, requirements: [{ name: 'HbA1c' }] }, DESK);
        const [warned] = appointmentHandlers.byId({ id: appointment.id }).requirements;
        expect(warned?.name).toBe('HbA1c');
    });

    it('planned as the next procedure, wait for a booking that takes them over', () => {
        const visited = book(checkupId, 0);
        const visit = visitHandlers.checkIn({ appointmentId: visited.id });
        visitHandlers.setProcedures({
            visitId: visit.id,
            procedures: [{ procedureId: checkupId, quantity: 1 }],
            nextProcedures: [{ procedureId: implantId, tooth: null }],
        });
        expect(requirementHandlers.followUp()[0]?.procedures).toEqual(['Implant']);

        requirementHandlers.markDone({ ids: [idOf('CBCT')] });
        const appointment = book(implantId, 1);
        expect(summary()).toEqual(['Vitamin D pending', 'CBCT done']);
        expect(appointmentHandlers.byId({ id: appointment.id }).requirements).toHaveLength(2);
    });

    it('keep what was told when the work is swapped for other work that needs it too', () => {
        procedureHandlers.update({ id: checkupId, requirements: [{ name: 'CBCT' }] });
        const booked = book(implantId, 1);
        requirementHandlers.markRequested({ ids: [idOf('CBCT')], via: 'whatsapp' }, DESK);
        const procedures = [{ procedureId: checkupId, quantity: 1 }];
        appointmentHandlers.update({ id: booked.id, procedures });
        const [shown] = appointmentHandlers.byId({ id: booked.id }).requirements;
        expect(shown).toMatchObject({ name: 'CBCT', status: 'requested' });
    });

    it('go with the patient when the patient is deleted', () => {
        book(implantId, 1);
        patientHandlers.delete({ id: patientId });
        expect(getDb().patientRequirements).toEqual([]);
    });

    it('come back from the clinic file with their dates', () => {
        book(implantId, 1);
        requirementHandlers.markRequested({ ids: [idOf('CBCT')], via: 'whatsapp' }, DESK);
        const read = parseLocal(serializeLocal(getDb()));
        expect(read.patientRequirements).toEqual(getDb().patientRequirements);
        expect(read.requirements).toEqual(getDb().requirements);
    });
});

describe('who may set them up', () => {
    it('refuses the desk phone the names and the message, and lets it update a patient', () => {
        const { token } = provisionDemo('secretary', null);
        expect(() => admit('requirement.setNameActive', token)).toThrow(DemoError);
        expect(() => admit('settings.update', token, { requirementTemplate: 'x' })).toThrow(DemoError);
        expect(admit('requirement.markDone', token).label).toBe('Demo secretary');
    });
});
