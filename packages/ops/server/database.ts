import { Database } from 'bun:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export function openDatabase(path: string, schema: string): Database {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    const db = new Database(path);
    db.run('PRAGMA journal_mode = WAL');
    db.run('PRAGMA busy_timeout = 2000');
    db.run(schema);
    return db;
}
