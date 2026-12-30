import type { Database } from 'bun:sqlite';
import { z } from 'zod';
import { openDatabase } from '../database.ts';
import { PHONES } from './slides.ts';

const SCHEMA =
    'CREATE TABLE IF NOT EXISTS walkthrough (id INTEGER PRIMARY KEY CHECK (id = 1), body TEXT NOT NULL)';

const recordingSchema = z.object({
    at: z.number(),
    /** The folder under the video directory that holds this recording. */
    folder: z.string(),
    commit: z.string(),
    slidesKey: z.string(),
    phones: z.array(z.enum(PHONES)),
});

export type Recording = z.infer<typeof recordingSchema>;

/** Remembers which slides the saved videos show. */
export class WalkthroughStore {
    private readonly db: Database;

    constructor(path: string) {
        this.db = openDatabase(path, SCHEMA);
    }

    save(recording: Recording): void {
        this.db.run('INSERT OR REPLACE INTO walkthrough VALUES (1, ?)', [JSON.stringify(recording)]);
    }

    read(): Recording | null {
        const row = this.db.query<{ body: string }, []>('SELECT body FROM walkthrough WHERE id = 1').get();
        return row ? recordingSchema.parse(JSON.parse(row.body)) : null;
    }
}
