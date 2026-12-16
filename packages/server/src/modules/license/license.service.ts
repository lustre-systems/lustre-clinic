import {
    ERROR_CODE,
    type ErrorCode,
    LICENSE_ENDING_DAYS,
    type LicenseState,
    type LicenseStatus,
    REF_ALPHABET,
    todayKey,
} from '@lustre/shared';
import { desc, eq } from 'drizzle-orm';
import { config } from '../../config.ts';
import { db, type Executor } from '../../db/index.ts';
import { license, licenseHistory } from '../../db/schema.ts';
import { AppError } from '../../errors/AppError.ts';
import { logger } from '../../logger.ts';
import { settingsService } from '../settings/settings.service.ts';
import { readLicense } from './license.code.ts';
import { licenseVerifyingKey } from './license.key.ts';

type ProcedureType = 'query' | 'mutation' | 'subscription';

const CLINIC_ID_LENGTH = 4;
const DAY_MS = 86_400_000;

let enforced = config.LICENSE_ENFORCED;

export function setLicensingEnforced(on: boolean): void {
    enforced = on;
}

function newClinicId(): string {
    const bytes = crypto.getRandomValues(new Uint8Array(CLINIC_ID_LENGTH));
    return `LC-${Array.from(bytes, (byte) => REF_ALPHABET[byte % REF_ALPHABET.length]).join('')}`;
}

async function licenseRow(tx: Executor = db, lock = false) {
    await tx.insert(license).values({ id: 1, clinicId: newClinicId() }).onConflictDoNothing();
    const query = tx.select().from(license).where(eq(license.id, 1));
    const [row] = lock ? await query.for('update') : await query;
    if (!row) throw AppError.internal('license row missing');
    return row;
}

function daysBetween(from: string, to: string): number {
    return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

export function licenseStateOn(
    until: string | null,
    today: string,
): { state: LicenseState; daysLeft: number | null } {
    if (until === null) return { state: 'missing', daysLeft: null };
    const daysLeft = Math.max(0, daysBetween(today, until) + 1);
    if (daysLeft === 0) return { state: 'expired', daysLeft };
    return { state: daysLeft <= LICENSE_ENDING_DAYS ? 'ending' : 'active', daysLeft };
}

function refused(code: ErrorCode, message: string, httpStatus = 422): AppError {
    return new AppError(code, message, httpStatus);
}

export const licenseService = {
    async status(now: Date = new Date()): Promise<LicenseStatus> {
        const [row, history, settings] = await Promise.all([
            licenseRow(),
            db.select().from(licenseHistory).orderBy(desc(licenseHistory.at)),
            settingsService.get(),
        ]);
        return {
            ...licenseStateOn(row.until, todayKey(now.getTime())),
            until: row.until,
            clinicId: row.clinicId,
            clinicName: settings.clinicName,
            enforced,
            history: history.map((entry) => ({
                at: entry.at.toISOString(),
                until: entry.until,
                kind: entry.kind,
            })),
        };
    },

    async apply(code: string, now: Date = new Date()): Promise<LicenseStatus> {
        const claims = readLicense(code, licenseVerifyingKey());
        if (!claims) throw refused(ERROR_CODE.LICENSE_MALFORMED, 'License code is malformed', 400);

        const outcome = await db.transaction(async (tx) => {
            const current = await licenseRow(tx, true);

            if (claims.clinicId !== current.clinicId) {
                throw refused(ERROR_CODE.LICENSE_WRONG_CLINIC, 'License is for another clinic');
            }
            if (claims.until < todayKey(now.getTime())) {
                throw refused(ERROR_CODE.LICENSE_ALREADY_EXPIRED, 'License has already expired');
            }
            if (current.until !== null && claims.until < current.until) {
                throw refused(ERROR_CODE.LICENSE_OLDER_THAN_CURRENT, 'License ends before the current one');
            }
            if (current.until === claims.until) return null;

            const kind = current.until === null ? 'activated' : 'extended';
            await tx
                .update(license)
                .set({ code, until: claims.until, issuedAt: claims.issuedAt, updatedAt: now })
                .where(eq(license.id, 1));
            await tx.insert(licenseHistory).values({
                id: Bun.randomUUIDv7(),
                at: now,
                until: claims.until,
                kind,
                issuedAt: claims.issuedAt,
            });
            return { kind, clinicId: current.clinicId };
        });

        if (outcome) logger.info({ ...outcome, until: claims.until }, 'license applied');
        return this.status(now);
    },

    async assertAllows(type: ProcedureType, now: Date = new Date()): Promise<void> {
        if (!enforced) return;
        const [row] = await db.select({ until: license.until }).from(license).where(eq(license.id, 1));
        const { state } = licenseStateOn(row?.until ?? null, todayKey(now.getTime()));
        if (state === 'missing') throw refused(ERROR_CODE.LICENSE_REQUIRED, 'No valid license', 403);
        if (state === 'expired' && type !== 'query') {
            throw refused(ERROR_CODE.LICENSE_EXPIRED, 'License has expired; the clinic is view-only', 403);
        }
    },
};
