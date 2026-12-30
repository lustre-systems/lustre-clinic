import type { Database } from 'bun:sqlite';
import { openDatabase } from '../database.ts';

const SCHEMA =
    'CREATE TABLE IF NOT EXISTS upgrade_batch (id INTEGER PRIMARY KEY CHECK (id = 1), thread_id TEXT NOT NULL)';

/** Remembers the thread of the newest batch. */
export class UpgradeStore {
    private readonly db: Database;

    constructor(path: string) {
        this.db = openDatabase(path, SCHEMA);
    }

    save(threadId: string): void {
        this.db.run('INSERT OR REPLACE INTO upgrade_batch VALUES (1, ?)', [threadId]);
    }

    threadId(): string | null {
        const query = this.db.query<{ threadId: string }, []>(
            'SELECT thread_id AS threadId FROM upgrade_batch WHERE id = 1',
        );
        return query.get()?.threadId ?? null;
    }
}
