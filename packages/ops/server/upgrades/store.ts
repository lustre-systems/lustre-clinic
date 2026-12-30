import type { Database } from 'bun:sqlite';
import { openDatabase } from '../database.ts';

const SCHEMA =
    'CREATE TABLE IF NOT EXISTS upgrade_threads (branch TEXT PRIMARY KEY, thread_id TEXT NOT NULL)';

export interface UpgradeThread {
    branch: string;
    threadId: string;
}

/** The newest agent thread for each Renovate branch. */
export class UpgradeStore {
    private readonly db: Database;

    constructor(path: string) {
        this.db = openDatabase(path, SCHEMA);
    }

    save({ branch, threadId }: UpgradeThread): void {
        this.db.run('INSERT OR REPLACE INTO upgrade_threads VALUES (?, ?)', [branch, threadId]);
    }

    all(): UpgradeThread[] {
        const query = this.db.query<UpgradeThread, []>(
            'SELECT branch, thread_id AS threadId FROM upgrade_threads',
        );
        return query.all();
    }
}
