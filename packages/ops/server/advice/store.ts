import type { Database } from 'bun:sqlite';
import { z } from 'zod';
import { openDatabase } from '../database.ts';
import { adviceSchema } from './claude.ts';

const SCHEMA =
    'CREATE TABLE IF NOT EXISTS advice (id INTEGER PRIMARY KEY CHECK (id = 1), body TEXT NOT NULL)';

const savedAdviceSchema = adviceSchema.extend({
    at: z.number(),
    plans: z.string(),
    /** The versions each branch had when Claude looked, to tell when the advice is out of date. */
    versions: z.record(z.string(), z.string()),
});

export type SavedAdvice = z.infer<typeof savedAdviceSchema>;

export class AdviceStore {
    private readonly db: Database;

    constructor(path: string) {
        this.db = openDatabase(path, SCHEMA);
    }

    save(advice: SavedAdvice): void {
        this.db.run('INSERT OR REPLACE INTO advice VALUES (1, ?)', [JSON.stringify(advice)]);
    }

    read(): SavedAdvice | null {
        const row = this.db.query<{ body: string }, []>('SELECT body FROM advice WHERE id = 1').get();
        if (!row) return null;
        // Advice saved in an older format is worth asking for again, not migrating.
        const saved = savedAdviceSchema.safeParse(JSON.parse(row.body));
        return saved.success ? saved.data : null;
    }
}
