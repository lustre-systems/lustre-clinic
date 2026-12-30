import type { Database } from 'bun:sqlite';
import { z } from 'zod';
import { openDatabase } from '../database.ts';
import { DEPLOY_KINDS } from './kinds.ts';

const SCHEMA =
    'CREATE TABLE IF NOT EXISTS deploy (id INTEGER PRIMARY KEY CHECK (id = 1), body TEXT NOT NULL)';

const deploySchema = z.object({
    action: z.enum([...DEPLOY_KINDS, 'retry']),
    version: z.string(),
    startedAt: z.number(),
    pid: z.number(),
    logPath: z.string(),
    exitPath: z.string(),
    secretPath: z.string().nullable(),
});

export type SavedDeploy = z.infer<typeof deploySchema>;

/** Remembers the newest deploy. */
export class DeployStore {
    private readonly db: Database;

    constructor(path: string) {
        this.db = openDatabase(path, SCHEMA);
    }

    save(deploy: SavedDeploy): void {
        this.db.run('INSERT OR REPLACE INTO deploy VALUES (1, ?)', [JSON.stringify(deploy)]);
    }

    read(): SavedDeploy | null {
        const row = this.db.query<{ body: string }, []>('SELECT body FROM deploy WHERE id = 1').get();
        return row ? deploySchema.parse(JSON.parse(row.body)) : null;
    }
}
