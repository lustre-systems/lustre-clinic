import { join } from 'node:path';
import { z } from 'zod';
import { REPO_ROOT } from '../config.ts';
import { gh } from '../gh.ts';

const MIGRATIONS_DIR = join(REPO_ROOT, 'packages/server/src/db/migrations');

const journalSchema = z.object({ entries: z.array(z.object({ tag: z.string() })) });
const releaseSchema = z.object({ tagName: z.string() });

export interface Migration {
    name: string;
    hash: string;
}

export interface MigrationState {
    name: string | null;
    behind: number | null;
}

export function parseRelease(output: string): string {
    const { tagName } = releaseSchema.parse(JSON.parse(output));
    return tagName.replace(/^v/, '');
}

/** From GitHub, because this checkout can be behind it. */
export async function readLatestRelease(): Promise<string> {
    const output = await gh(['release', 'view', '--json', 'tagName']);
    return parseRelease(output);
}

/**
 * In the order Drizzle runs them, which is the journal's and not always the file numbers'. It records the
 * SHA-256 of each file, which is what health.check reports.
 */
export async function readMigrations(): Promise<Migration[]> {
    const { entries } = journalSchema.parse(
        await Bun.file(join(MIGRATIONS_DIR, 'meta/_journal.json')).json(),
    );
    const migrations: Migration[] = [];
    for (const { tag } of entries) {
        const sql = await Bun.file(join(MIGRATIONS_DIR, `${tag}.sql`)).text();
        const hash = new Bun.CryptoHasher('sha256').update(sql).digest('hex');
        migrations.push({ name: tag, hash });
    }
    return migrations;
}

export function describeMigration(hash: string | null, migrations: Migration[]): MigrationState {
    const index = migrations.findIndex((migration) => migration.hash === hash);
    const found = migrations[index];
    if (!found) return { name: null, behind: null };
    return { name: found.name, behind: migrations.length - 1 - index };
}
