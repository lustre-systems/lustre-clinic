import { randomUUID } from 'node:crypto';
import { rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run } from '../run.ts';

export const PASSWORD_VARIABLE = 'LUSTRE_SUDO_PASSWORD_FILE';

/** Asks a Bun started in the repo root, because that is where `bun ship` reads `.env`. */
export async function hasPasswordFile(): Promise<boolean> {
    const script = `process.exit(process.env.${PASSWORD_VARIABLE} ? 0 : 1)`;
    const result = await run(['bun', '-e', script]);
    return result.exitCode === 0;
}

/** For the length of one deploy: job.sh deletes it. In memory where the system has a runtime directory. */
export async function writePasswordFile(password: string): Promise<string> {
    const directory = process.env.XDG_RUNTIME_DIR ?? tmpdir();
    const path = join(directory, `lustre-ops-${randomUUID()}`);
    await writeFile(path, `${password}\n`, { mode: 0o600, flag: 'wx' });
    return path;
}

export async function removePasswordFile(path: string | null): Promise<void> {
    if (path) await rm(path, { force: true });
}
