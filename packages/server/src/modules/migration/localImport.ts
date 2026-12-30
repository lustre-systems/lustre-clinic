import { Database } from 'bun:sqlite';
import {
    assembleLocalClinicFile,
    deriveClinicKeys,
    ERROR_CODE,
    isAcceptableGzip,
    isEnvelope,
    LOCAL_CLINIC_META_SQL,
    LOCAL_CLINIC_ROWS_SQL,
    type LocalClinicFile,
    localClinicFileSchema,
    parseRecoveryCode,
} from '@lustre/shared';
import { sql } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import { decrypt } from '../../backup/crypto.ts';
import { db, type Executor } from '../../db/index.ts';
import {
    appointmentProcedures,
    appointments,
    branches,
    clinicDays,
    customQuestions,
    expenseCategories,
    expenses,
    patientRequirements,
    patients,
    payments,
    procedureRequirements,
    procedureTypes,
    refEdits,
    reminders,
    requirements,
    settings,
    visitNextProcedures,
    visitProcedures,
    visits,
} from '../../db/schema.ts';
import { AppError } from '../../errors/AppError.ts';
import { monthStart } from '../expense/expense.service.ts';
import { backfillPatientBranches } from '../patient/patient.service.ts';

const CHUNK = 500;

export interface LocalImportSummary {
    branches: number;
    procedures: number;
    patients: number;
    appointments: number;
    visits: number;
    payments: number;
}

// A phone's Drive backup is sealed with a key from the clinic's recovery code; an exported file
// or an older backup is plain gzip.
function unsealed(file: Uint8Array, recoveryCode: string | undefined): Uint8Array {
    if (!isEnvelope(file)) return file;
    const secret = recoveryCode ? parseRecoveryCode(recoveryCode) : null;
    if (!secret) throw new AppError(ERROR_CODE.VALIDATION, 'the clinic file needs its recovery code');
    try {
        return decrypt(file, Buffer.from(deriveClinicKeys(secret).backup));
    } catch {
        throw new AppError(ERROR_CODE.VALIDATION, 'the recovery code does not open this clinic file');
    }
}

export function parseLocalClinicFile(file: Uint8Array, recoveryCode?: string): LocalClinicFile {
    const gzipped = unsealed(file, recoveryCode);
    let assembled: unknown;
    try {
        if (!isAcceptableGzip(gzipped)) throw new Error('not gzip');
        const snapshot = Database.deserialize(Bun.gunzipSync(new Uint8Array(gzipped)), { readonly: true });
        try {
            assembled = assembleLocalClinicFile(
                snapshot.query<{ tbl: string; json: string }, []>(LOCAL_CLINIC_ROWS_SQL).all(),
                snapshot.query<{ key: string; value: string }, []>(LOCAL_CLINIC_META_SQL).all(),
            );
        } finally {
            snapshot.close();
        }
    } catch {
        throw new AppError(ERROR_CODE.VALIDATION, 'the clinic file is not a clinic snapshot');
    }
    const parsed = localClinicFileSchema.safeParse(assembled);
    if (!parsed.success) {
        const where = parsed.error.issues[0]?.path.join('.') || 'the file';
        throw new AppError(
            ERROR_CODE.VALIDATION,
            `the clinic file is not one this server reads (at ${where})`,
        );
    }
    return parsed.data;
}

async function insertAll<T extends PgTable>(executor: Executor, table: T, rows: T['$inferInsert'][]) {
    for (let start = 0; start < rows.length; start += CHUNK) {
        await executor.insert(table).values(rows.slice(start, start + CHUNK));
    }
}

function parentsFirst<T extends { parentId: string | null }>(rows: T[]): T[] {
    return [...rows.filter((row) => row.parentId === null), ...rows.filter((row) => row.parentId !== null)];
}

export async function importLocalClinic(file: LocalClinicFile): Promise<LocalImportSummary> {
    const clinic = file.db;

    await db.transaction(async (tx) => {
        await tx.execute(sql`LOCK TABLE patients, appointments, expenses IN SHARE ROW EXCLUSIVE MODE`);
        const [held] = await tx.execute<{ patients: number; appointments: number; expenses: number }>(sql`
            SELECT (SELECT count(*) FROM patients)::int AS patients,
                   (SELECT count(*) FROM appointments)::int AS appointments,
                   (SELECT count(*) FROM expenses)::int AS expenses
        `);
        if (held && (held.patients > 0 || held.appointments > 0 || held.expenses > 0)) {
            throw new AppError(
                ERROR_CODE.VALIDATION,
                `this server already holds a clinic (${held.patients} patients, ${held.appointments} appointments, ${held.expenses} expenses); import into an empty one`,
            );
        }

        await tx.delete(expenses);
        await tx.delete(expenseCategories);
        await tx.delete(clinicDays);
        await tx.delete(branches);
        await tx.delete(procedureRequirements);
        await tx.delete(requirements);
        await tx.delete(procedureTypes);
        await tx.delete(customQuestions);

        await insertAll(tx, branches, clinic.branches);
        await insertAll(tx, clinicDays, clinic.clinicDays);
        await insertAll(tx, procedureTypes, parentsFirst(clinic.procedureTypes));
        await insertAll(tx, customQuestions, clinic.customQuestions);
        await insertAll(tx, patients, clinic.patients);
        await insertAll(tx, appointments, clinic.appointments);
        await insertAll(tx, appointmentProcedures, clinic.appointmentProcedures);
        await insertAll(
            tx,
            visits,
            clinic.visits.map(({ nextProcedures: _, ...visit }) => visit),
        );
        await insertAll(
            tx,
            visitNextProcedures,
            clinic.visits.flatMap((visit) =>
                visit.nextProcedures.map((next, sortOrder) => ({
                    id: Bun.randomUUIDv7(),
                    visitId: visit.id,
                    ...next,
                    sortOrder,
                })),
            ),
        );
        await insertAll(tx, visitProcedures, clinic.visitProcedures);
        await backfillPatientBranches(tx);
        await insertAll(tx, payments, clinic.payments);
        await insertAll(tx, reminders, clinic.reminders);
        await insertAll(tx, refEdits, clinic.refEdits);
        await insertAll(tx, requirements, clinic.requirements);
        await insertAll(tx, procedureRequirements, clinic.procedureRequirements);
        await insertAll(tx, patientRequirements, clinic.patientRequirements);
        await insertAll(tx, expenseCategories, clinic.expenseCategories);
        await insertAll(
            tx,
            expenses,
            clinic.expenses.map((row) => ({ ...row, month: monthStart(row.month) })),
        );

        const { requireProvisioning: _, ...setup } = clinic.settings;
        const values = { ...setup, updatedAt: new Date() };
        await tx
            .insert(settings)
            .values({ id: 1, ...values })
            .onConflictDoUpdate({ target: settings.id, set: values });
    });

    return {
        branches: clinic.branches.length,
        procedures: clinic.procedureTypes.length,
        patients: clinic.patients.length,
        appointments: clinic.appointments.length,
        visits: clinic.visits.length,
        payments: clinic.payments.length,
    };
}
