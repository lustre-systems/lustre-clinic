import { generateKeyPairSync } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { deflateSync } from 'node:zlib';
import { rawPublicKey, signLicense } from '../packages/server/src/modules/license/license.code';
import { qrModules } from '../packages/shared/src/grant';
import { fail, option, ROOT, remote, shellQuote, sshHost, stackDir } from './clinicServer';

const SCRIPT = 'license';
const USAGE = [
    'usage:',
    '  bun license issue --clinic <id> --until <YYYY-MM-DD> [--key <path>] [--out <file.png>]',
    '  bun license set <code> [--stack=prod|dev] [--host=user@address]',
    '  bun license status [--stack=prod|dev] [--host=user@address]',
    '  bun license keygen [--key <path>]',
].join('\n');

const DEFAULT_KEY = resolve(homedir(), '.config/lustre/license-signing.pem');

function flag(name: string): string | undefined {
    const at = process.argv.indexOf(`--${name}`);
    const next = at === -1 ? undefined : process.argv[at + 1];
    return option(name) ?? (next?.startsWith('--') ? undefined : next);
}

function keyPath(): string {
    const path = resolve(flag('key') ?? process.env.LUSTRE_LICENSE_KEY ?? DEFAULT_KEY);
    const fromRoot = relative(ROOT, path);
    const outside = fromRoot === '..' || fromRoot.startsWith(`..${sep}`) || isAbsolute(fromRoot);
    if (!outside) fail(SCRIPT, 'the signing key must live outside the repository');
    return path;
}

const PNG_SIGNATURE = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
const SCALE = 8;
const QUIET = 4;

function chunk(type: string, data: Uint8Array): Uint8Array {
    const body = new Uint8Array(4 + data.length);
    body.set(new TextEncoder().encode(type));
    body.set(data, 4);
    const out = new Uint8Array(12 + data.length);
    const view = new DataView(out.buffer);
    view.setUint32(0, data.length);
    out.set(body, 4);
    view.setUint32(8 + data.length, Bun.hash.crc32(body));
    return out;
}

function qrPng(text: string): Uint8Array {
    const modules = qrModules(text);
    const size = (modules.length + QUIET * 2) * SCALE;
    const raw = new Uint8Array(size * (size + 1)).fill(255);
    for (let y = 0; y < size; y += 1) {
        raw[y * (size + 1)] = 0;
        for (let x = 0; x < size; x += 1) {
            const dark = modules[Math.floor(y / SCALE) - QUIET]?.[Math.floor(x / SCALE) - QUIET] === true;
            if (dark) raw[y * (size + 1) + 1 + x] = 0;
        }
    }
    const header = new Uint8Array(13);
    const view = new DataView(header.buffer);
    view.setUint32(0, size);
    view.setUint32(4, size);
    header.set([8, 0, 0, 0, 0], 8);
    const parts = [
        PNG_SIGNATURE,
        chunk('IHDR', header),
        chunk('IDAT', deflateSync(raw)),
        chunk('IEND', new Uint8Array()),
    ];
    return Uint8Array.from(parts.flatMap((part) => [...part]));
}

async function issue(): Promise<void> {
    const clinicId = flag('clinic')?.trim().toUpperCase();
    const until = flag('until')?.trim();
    if (!clinicId || !until) fail(SCRIPT, USAGE);
    const path = keyPath();
    const key = Bun.file(path);
    if (!(await key.exists())) fail(SCRIPT, `no signing key at ${path}. Pass --key=<path>.`);

    let code: string;
    try {
        code = signLicense({ clinicId, until, issuedAt: new Date() }, await key.text());
    } catch (error) {
        fail(SCRIPT, error instanceof Error ? error.message : String(error));
    }
    const out = resolve(flag('out') ?? `license-${clinicId}-${until}.png`);
    await Bun.write(out, qrPng(code));
    process.stdout.write(`\nLicense for ${clinicId} until ${until}:\n\n${code}\n\nQR: ${out}\n\n`);
}

async function onServer(words: string): Promise<void> {
    const stack = option('stack') ?? 'prod';
    if (stack !== 'prod' && stack !== 'dev') fail(SCRIPT, '--stack takes prod or dev');
    const host = await sshHost(SCRIPT);
    const command = `cd ${stackDir(stack)} && docker compose run --rm -T server license ${words}`;
    try {
        process.stdout.write(await remote(host, command));
    } catch (error) {
        fail(SCRIPT, error instanceof Error ? error.message : String(error));
    }
}

async function set(): Promise<void> {
    const code = process.argv.slice(3).find((arg) => !arg.startsWith('--'));
    if (!code) fail(SCRIPT, USAGE);
    await onServer(`set ${shellQuote(code)}`);
}

async function status(): Promise<void> {
    await onServer('status');
}

async function keygen(): Promise<void> {
    const path = keyPath();
    if (await Bun.file(path).exists()) fail(SCRIPT, `${path} already exists; it is never overwritten`);
    const { privateKey } = generateKeyPairSync('ed25519');
    const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
    await mkdir(dirname(path), { recursive: true, mode: 0o700 });
    await writeFile(path, pem, { mode: 0o600, flag: 'wx' });
    process.stdout.write(
        `Signing key written to ${path}. Keep it off the repo and back it up.\n` +
            `Public key for packages/server/src/modules/license/license.key.ts:\n${rawPublicKey(pem)}\n` +
            'Codes it signs only work on servers built and deployed with that public key.\n',
    );
}

const COMMANDS: Record<string, () => Promise<void>> = { issue, set, status, keygen };
const run = COMMANDS[process.argv[2] ?? ''];
if (!run) fail(SCRIPT, USAGE);
await run();
