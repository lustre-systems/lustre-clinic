import type { Database } from 'bun:sqlite';
import { openDatabase } from '../database.ts';
import { type ClinicDetails, detailsSchema } from './details.ts';
import type { HealthCheck } from './health.ts';
import { type ClinicPhones, clinicPhonesSchema } from './phones.ts';

const KEEP_MS = 30 * 86_400_000;

// Keeps each clinic's newest answer whatever its age: lastAnswer() needs it for a clinic that stays offline.
const PRUNE = `
    DELETE FROM health_checks WHERE checked_at < ? AND (clinic, checked_at) NOT IN (
        SELECT clinic, MAX(checked_at) FROM health_checks WHERE status != 'offline' GROUP BY clinic
    )
`;

const SCHEMA = `
    CREATE TABLE IF NOT EXISTS health_checks (
        clinic TEXT NOT NULL,
        checked_at INTEGER NOT NULL,
        status TEXT NOT NULL,
        server_version TEXT,
        migration TEXT,
        PRIMARY KEY (clinic, checked_at)
    );
    CREATE TABLE IF NOT EXISTS clinic_details (
        clinic TEXT PRIMARY KEY,
        body TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS clinic_phones (
        clinic TEXT PRIMARY KEY,
        body TEXT NOT NULL
    );
`;

export class ClinicStore {
    private readonly db: Database;

    constructor(path: string) {
        this.db = openDatabase(path, SCHEMA);
    }

    addCheck(clinic: string, check: HealthCheck): void {
        this.db.run('INSERT OR REPLACE INTO health_checks VALUES (?, ?, ?, ?, ?)', [
            clinic,
            check.checkedAt,
            check.status,
            check.serverVersion,
            check.migration,
        ]);
        this.db.run(PRUNE, [check.checkedAt - KEEP_MS]);
    }

    /** Newest first. */
    recentChecks(clinic: string, limit: number): HealthCheck[] {
        const query = this.db.query<HealthCheck, [string, number]>(`
            SELECT checked_at AS checkedAt, status, server_version AS serverVersion, migration
            FROM health_checks WHERE clinic = ? ORDER BY checked_at DESC LIMIT ?
        `);
        return query.all(clinic, limit);
    }

    /** The newest check the clinic answered, so an offline clinic still shows what it was running. */
    lastAnswer(clinic: string): HealthCheck | null {
        const query = this.db.query<HealthCheck, [string]>(`
            SELECT checked_at AS checkedAt, status, server_version AS serverVersion, migration
            FROM health_checks WHERE clinic = ? AND status != 'offline' ORDER BY checked_at DESC LIMIT 1
        `);
        return query.get(clinic);
    }

    saveDetails(clinic: string, details: ClinicDetails): void {
        this.db.run('INSERT OR REPLACE INTO clinic_details VALUES (?, ?)', [clinic, JSON.stringify(details)]);
    }

    details(clinic: string): ClinicDetails | null {
        const query = this.db.query<{ body: string }, [string]>(
            'SELECT body FROM clinic_details WHERE clinic = ?',
        );
        const row = query.get(clinic);
        return row ? detailsSchema.parse(JSON.parse(row.body)) : null;
    }

    savePhones(clinic: string, phones: ClinicPhones): void {
        this.db.run('INSERT OR REPLACE INTO clinic_phones VALUES (?, ?)', [clinic, JSON.stringify(phones)]);
    }

    phones(clinic: string): ClinicPhones | null {
        const query = this.db.query<{ body: string }, [string]>(
            'SELECT body FROM clinic_phones WHERE clinic = ?',
        );
        const row = query.get(clinic);
        return row ? clinicPhonesSchema.parse(JSON.parse(row.body)) : null;
    }
}
