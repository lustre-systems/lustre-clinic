import { Database } from 'bun:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { type ClinicDetails, detailsSchema } from './details.ts';
import type { HealthCheck } from './health.ts';

const KEEP_MS = 30 * 86_400_000;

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
`;

export class ClinicStore {
    private readonly db: Database;

    constructor(path: string) {
        if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
        this.db = new Database(path);
        this.db.run('PRAGMA journal_mode = WAL');
        this.db.run(SCHEMA);
    }

    addCheck(clinic: string, check: HealthCheck): void {
        this.db.run('INSERT OR REPLACE INTO health_checks VALUES (?, ?, ?, ?, ?)', [
            clinic,
            check.checkedAt,
            check.status,
            check.serverVersion,
            check.migration,
        ]);
        this.db.run('DELETE FROM health_checks WHERE checked_at < ?', [check.checkedAt - KEEP_MS]);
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
}
