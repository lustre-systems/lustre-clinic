import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { REPO_ROOT } from '../config.ts';

const MIGRATIONS_DIR = join(REPO_ROOT, 'packages/server/src/db/migrations');

export interface Migration {
    name: string;
    hash: string;
}

export interface MigrationState {
    name: string | null;
    behind: number | null;
}

export function newestRelease(changelog: string): string | null {
    const heading = /^## \[(\d+\.\d+\.\d+)\]/m.exec(changelog);
    return heading?.[1] ?? null;
}

export async function readNewestRelease(): Promise<string | null> {
    const changelog = await Bun.file(join(REPO_ROOT, 'CHANGELOG.md')).text();
    return newestRelease(changelog);
}

/** Oldest first. Drizzle records the SHA-256 of each file, which is what health.check reports. */
export async function readMigrations(): Promise<Migration[]> {
    const names = await readdir(MIGRATIONS_DIR);
    const files = names.filter((name) => name.endsWith('.sql')).sort();
    const migrations: Migration[] = [];
    for (const file of files) {
        const sql = await Bun.file(join(MIGRATIONS_DIR, file)).text();
        const hash = new Bun.CryptoHasher('sha256').update(sql).digest('hex');
        migrations.push({ name: file.replace('.sql', ''), hash });
    }
    return migrations;
}

export function describeMigration(hash: string | null, migrations: Migration[]): MigrationState {
    const index = migrations.findIndex((migration) => migration.hash === hash);
    const found = migrations[index];
    if (!found) return { name: null, behind: null };
    return { name: found.name, behind: migrations.length - 1 - index };
}
