import {
    assembleLocalClinicFile,
    EnvelopeKeyError,
    formatRecoveryCode,
    isEnvelope,
    LAB_EXPENSE_CATEGORY_ID,
    LAB_EXPENSE_CATEGORY_NAME,
    LOCAL_CLINIC_FORMAT,
    LOCAL_CLINIC_META_SQL,
    LOCAL_CLINIC_ROWS_SQL,
    LOCAL_CLINIC_TABLES_SQL,
    LOCAL_CLINIC_VERSION,
    openEnvelope,
    parseRecoveryCode,
    sealEnvelope,
    sqlcipherKeyPragma,
} from '@lustre/shared';
import { File, Paths } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';
import { gzipSync } from 'fflate';
import { type DemoDb, getDb, setDb } from './db';
import { noteDriveUnsaved, noteLastDriveBackupAt } from './exported';
import {
    freshLocalDb,
    hasRecords,
    inflateSnapshot,
    LocalStoreError,
    parseLocal,
    readLocalFile,
    reviveLocal,
    serializeLocal,
} from './localFormat';
import { emptyDb } from './seed';
import {
    beginSwitch,
    createVault,
    finishSwitch,
    forgetVault,
    hydrateVault,
    keysOf,
    previousCode,
    randomIv,
    readVault,
    restoreVault,
    revertSwitch,
    type Vault,
} from './vault';

// The store is SQLCipher, keyed from the clinic's recovery code. A phone from before that has a
// plain `lustre-local.db`, copied over once. Every rebuild (that copy, or a restore that brings
// another clinic's code) is written in full to NEXT_DATABASE first and only then put in place,
// so a launch after a crash finds one whole store, never half of one.
const PLAIN_DATABASE = 'lustre-local.db';
const DATABASE = 'lustre-clinic.db';
const NEXT_DATABASE = 'lustre-clinic.next.db';
const SEALED_AT = 'sealedAt';
const EXPORTED_AT = 'exportedAt';
const DRIVE_BACKUP_AT = 'driveBackupAt';
const DRIVE_DIRTY = 'driveDirty';
const CLEAN = '0';

const LEGACY_MAIN = 'lustre-local.json';
const LEGACY_NEXT = 'lustre-local.next.json';
const LEGACY_EXPORTED = 'lustre-local.exported';
const LEGACY_MOVED = 'lustre-local.moved-to-sqlite.json';
// Copies kept aside on the phone are sealed with the clinic's backup key, like a Drive backup.
const PLAIN_ASIDE = [LEGACY_MOVED, 'lustre-local.replaced.json'];
const REPLACED = 'lustre-local.replaced.enc';

function file(name: string): File {
    return new File(Paths.document, name);
}

/** The clinic store is there but this phone no longer has its key: the recovery code opens it. */
class LocalLockedError extends LocalStoreError {}

let connection: SQLiteDatabase | null = null;

function sqlite(): typeof import('expo-sqlite') {
    return require('expo-sqlite') as typeof import('expo-sqlite');
}

// expo-sqlite gives a bare path (on Android, filesDir/SQLite); expo-file-system needs a file:// URI.
function databaseFile(name: string): File {
    const directory = String(sqlite().defaultDatabaseDirectory);
    return new File(directory.startsWith('file:') ? directory : `file://${directory}`, name);
}

function removeDatabase(name: string): void {
    for (const suffix of ['', '-wal', '-shm', '-journal']) {
        const found = databaseFile(`${name}${suffix}`);
        if (found.exists) found.delete();
    }
}

function openKeyed(name: string, key: Uint8Array): SQLiteDatabase {
    const opened = sqlite().openDatabaseSync(name);
    opened.execSync(sqlcipherKeyPragma(key));
    return opened;
}

/** Whether the file opens with this key, and, when asked, was finished by buildStore. */
function opensWith(name: string, key: Uint8Array, sealed = false): boolean {
    if (!databaseFile(name).exists) return false;
    let opened: SQLiteDatabase | null = null;
    try {
        opened = openKeyed(name, key);
        opened.getFirstSync('SELECT count(*) AS n FROM sqlite_master');
        if (!sealed) return true;
        return (
            opened.getFirstSync<{ value: string }>('SELECT value FROM clinic_meta WHERE key = ?', [
                SEALED_AT,
            ]) !== null
        );
    } catch {
        return false;
    } finally {
        try {
            opened?.closeSync();
        } catch {}
    }
}

interface StoredRow {
    tbl: string;
    id: string;
    json: string;
}

type MetaRow = { key: string; value: string };

/** Writes a whole store to NEXT_DATABASE in one transaction and checks every row is there. */
function buildStore(rows: readonly StoredRow[], meta: readonly MetaRow[], key: Uint8Array): void {
    removeDatabase(NEXT_DATABASE);
    const next = openKeyed(NEXT_DATABASE, key);
    try {
        next.execSync(LOCAL_CLINIC_TABLES_SQL);
        next.withTransactionSync(() => {
            for (const row of rows) insertRow(next, row);
            for (const { key: name, value } of meta) if (name !== SEALED_AT) writeMeta(next, name, value);
            writeMeta(next, SEALED_AT, new Date().toISOString());
        });
        const stored = next.getFirstSync<{ n: number }>('SELECT count(*) AS n FROM clinic_rows')?.n;
        if (stored !== rows.length) throw new LocalStoreError('the new store is missing rows');
    } catch (error) {
        next.closeSync();
        removeDatabase(NEXT_DATABASE);
        throw error;
    }
    next.closeSync();
}

function promoteNext(): void {
    removeDatabase(DATABASE);
    databaseFile(NEXT_DATABASE).moveSync(databaseFile(DATABASE));
}

function copyPlainStore(vault: Vault): void {
    const plain = sqlite().openDatabaseSync(PLAIN_DATABASE);
    let rows: StoredRow[];
    let meta: MetaRow[];
    try {
        plain.execSync(LOCAL_CLINIC_TABLES_SQL);
        rows = plain.getAllSync<StoredRow>(LOCAL_CLINIC_ROWS_SQL);
        meta = plain.getAllSync<MetaRow>(LOCAL_CLINIC_META_SQL);
    } finally {
        plain.closeSync();
    }
    buildStore(rows, meta, vault.keys.database);
    promoteNext();
    removeDatabase(PLAIN_DATABASE);
}

const RECORDS_SQL = `SELECT count(*) AS found FROM clinic_rows
     WHERE tbl IN ('patients', 'appointments', 'expenses')
        OR (tbl = 'expenseCategories' AND (id != ?
            OR json_extract(json, '$.name') != ? OR json_extract(json, '$.active') = 0))`;

function hasClinicRecords(database: SQLiteDatabase): boolean {
    return (
        database.getFirstSync<{ found: number }>(RECORDS_SQL, [
            LAB_EXPENSE_CATEGORY_ID,
            LAB_EXPENSE_CATEGORY_NAME,
        ])?.found !== 0
    );
}

/** A store that cannot be read counts as holding records, so it is never deleted on that account. */
function fileHasRecords(name: string, key: Uint8Array | null): boolean {
    const opened = key ? openKeyed(name, key) : sqlite().openDatabaseSync(name);
    try {
        return hasClinicRecords(opened);
    } catch {
        return true;
    } finally {
        opened.closeSync();
    }
}

/**
 * A plain store beside the encrypted one. Usually the copy finished and only the delete was cut
 * off, so it goes. But a plain store with records is never deleted on a guess: if the encrypted
 * store is empty it is copied in again, and if both have records the plain one is kept aside.
 */
function settleLeftoverPlain(vault: Vault): void {
    if (!fileHasRecords(PLAIN_DATABASE, null)) {
        removeDatabase(PLAIN_DATABASE);
        return;
    }
    if (!fileHasRecords(DATABASE, vault.keys.database)) {
        copyPlainStore(vault);
        return;
    }
    const aside = `lustre-local.kept-${Date.now()}.db`;
    for (const suffix of ['', '-wal']) {
        const found = databaseFile(`${PLAIN_DATABASE}${suffix}`);
        if (found.exists) found.moveSync(databaseFile(`${aside}${suffix}`));
    }
    removeDatabase(PLAIN_DATABASE);
}

function sealPlainAside(vault: Vault): void {
    for (const name of PLAIN_ASIDE) {
        const plain = file(name);
        if (!plain.exists) continue;
        const sealed = file(name.replace(/\.json$/, '.enc'));
        if (!sealed.exists)
            sealed.write(
                sealEnvelope(new TextEncoder().encode(plain.textSync()), vault.keys.backup, randomIv()),
            );
        plain.delete();
    }
}

/** Brings the files to one keyed store, whatever a crash left, and returns the vault that opens it. */
/** A rebuild a crash cut off: put it in place if it was finished for this code, otherwise drop it. */
function settleRebuild(vault: Vault | null): void {
    if (!databaseFile(NEXT_DATABASE).exists) return;
    const finished = vault !== null && opensWith(NEXT_DATABASE, vault.keys.database, true);
    if (finished && !opensWith(DATABASE, vault.keys.database)) promoteNext();
    else removeDatabase(NEXT_DATABASE);
}

/** The vault whose code opens the store, going back to the previous one if a switch never reached it. */
function vaultForStore(vault: Vault | null): Vault {
    if (!vault) throw new LocalLockedError('this phone no longer has the key to the clinic');
    if (opensWith(DATABASE, vault.keys.database)) {
        finishSwitch();
        return vault;
    }
    const previous = previousCode();
    if (!previous || !opensWith(DATABASE, keysOf(previous).database)) {
        throw new LocalLockedError('the key on this phone does not open the clinic');
    }
    revertSwitch();
    return readVault() as Vault;
}

function settleStore(): Vault {
    let vault = readVault();
    settleRebuild(vault);

    if (databaseFile(DATABASE).exists) {
        vault = vaultForStore(vault);
        if (databaseFile(PLAIN_DATABASE).exists) settleLeftoverPlain(vault);
    } else {
        vault ??= createVault();
        if (databaseFile(PLAIN_DATABASE).exists) copyPlainStore(vault);
    }
    sealPlainAside(vault);
    return vault;
}

function store(): SQLiteDatabase {
    if (connection) return connection;
    const vault = settleStore();
    const opened = openKeyed(DATABASE, vault.keys.database);
    opened.execSync(`
        PRAGMA journal_mode = WAL;
        PRAGMA synchronous = FULL;
        ${LOCAL_CLINIC_TABLES_SQL}
    `);
    connection = opened;
    return opened;
}

export function closeStore(): void {
    connection?.closeSync();
    connection = null;
}

/** Whether the clinic opens, without throwing for the shell to catch. */
export function localStoreLocked(): boolean {
    try {
        store();
        return false;
    } catch (error) {
        if (error instanceof LocalLockedError) return true;
        throw error;
    }
}

/** Opens a locked store with the code the doctor wrote down; false when it is not that clinic's code. */
export function unlockLocalStore(code: string): boolean {
    const secret = parseRecoveryCode(code);
    if (!secret || !databaseFile(DATABASE).exists) return false;
    const normalized = formatRecoveryCode(secret);
    if (!opensWith(DATABASE, keysOf(normalized).database)) return false;
    restoreVault(normalized);
    return true;
}

/** Puts a store nobody can open out of the way, kept whole, so the phone can start a clinic again. */
export function setLockedStoreAside(): void {
    closeStore();
    const aside = `lustre-clinic.locked-${Date.now()}.db`;
    // The -wal file can hold the newest writes, so it goes with the store.
    for (const suffix of ['', '-wal']) {
        const found = databaseFile(`${DATABASE}${suffix}`);
        if (found.exists) found.moveSync(databaseFile(`${aside}${suffix}`));
    }
    removeDatabase(DATABASE);
    forgetVault();
}

let onFile = new Map<string, StoredRow>();

const rowKey = (tbl: string, id: string) => `${tbl}/${id}`;

function rowsOf(db: DemoDb): Map<string, StoredRow> {
    const rows = new Map<string, StoredRow>();
    for (const [tbl, value] of Object.entries(db)) {
        const list: unknown[] = Array.isArray(value) ? value : [value];
        for (const row of list) {
            const { id, weekday } = row as { id?: string; weekday?: number };
            const key = id ?? (weekday === undefined ? tbl : String(weekday));
            rows.set(rowKey(tbl, key), { tbl, id: key, json: JSON.stringify(row) });
        }
    }
    return rows;
}

function insertRow(database: SQLiteDatabase, row: StoredRow): void {
    database.runSync(
        `INSERT INTO clinic_rows (tbl, id, json) VALUES (?, ?, ?)
         ON CONFLICT (tbl, id) DO UPDATE SET json = excluded.json`,
        [row.tbl, row.id, row.json],
    );
}

function writeMeta(database: SQLiteDatabase, key: string, value: string): void {
    database.runSync(
        `INSERT INTO clinic_meta (key, value) VALUES (?, ?)
         ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
        [key, value],
    );
}

function readMeta(key: string): string | null {
    return (
        store().getFirstSync<{ value: string }>('SELECT value FROM clinic_meta WHERE key = ?', [key])
            ?.value ?? null
    );
}

// Each edit writes a fresh stamp, so an upload clears the flag only if nothing changed while it ran.
function dirtyStamp(dirty: boolean): string {
    return dirty ? `${Date.now()}:${Math.random()}` : CLEAN;
}

function setDirty(database: SQLiteDatabase, dirty: boolean): void {
    writeMeta(database, DRIVE_DIRTY, dirtyStamp(dirty));
    noteDriveUnsaved(dirty);
}

function isDirty(stamp: string | null): boolean {
    return stamp !== null && stamp !== CLEAN;
}

let epoch = 0;

export function clinicEpoch(): number {
    return epoch;
}

function replaceStore(db: DemoDb, backedUpAt: Date | null): void {
    const database = store();
    const rows = rowsOf(db);
    epoch += 1;
    database.withTransactionSync(() => {
        database.runSync('DELETE FROM clinic_rows');
        for (const row of rows.values()) insertRow(database, row);
        if (backedUpAt) writeMeta(database, DRIVE_BACKUP_AT, backedUpAt.toISOString());
        else database.runSync('DELETE FROM clinic_meta WHERE key = ?', [DRIVE_BACKUP_AT]);
        setDirty(database, backedUpAt === null);
    });
    noteLastDriveBackupAt(backedUpAt);
    onFile = rows;
}

/** Opens another clinic under its own recovery code: the store is rebuilt with that code's key. */
function switchStore(db: DemoDb, backedUpAt: Date | null, code: string): void {
    const rows = rowsOf(db);
    const meta: MetaRow[] = [{ key: DRIVE_DIRTY, value: dirtyStamp(backedUpAt === null) }];
    if (backedUpAt) meta.push({ key: DRIVE_BACKUP_AT, value: backedUpAt.toISOString() });
    buildStore([...rows.values()], meta, keysOf(code).database);
    closeStore();
    beginSwitch(code);
    promoteNext();
    finishSwitch();
    store();
    epoch += 1;
    noteLastDriveBackupAt(backedUpAt);
    noteDriveUnsaved(backedUpAt === null);
    onFile = rows;
}

function readStore(): DemoDb | null {
    const rows = store().getAllSync<StoredRow>(LOCAL_CLINIC_ROWS_SQL);
    if (rows.length === 0) return null;

    const raw = emptyDb() as unknown as Record<string, unknown>;
    let hasSettings = false;
    try {
        for (const { tbl, json } of rows) {
            const list = raw[tbl];
            if (Array.isArray(list)) list.push(JSON.parse(json));
            else if (tbl === 'settings') {
                raw[tbl] = JSON.parse(json);
                hasSettings = true;
            }
        }
    } catch {
        throw new LocalStoreError('the clinic store is not readable');
    }
    if (!hasSettings) throw new LocalStoreError('the clinic store is missing part of the clinic');

    onFile = new Map(rows.map((row) => [rowKey(row.tbl, row.id), row]));
    return reviveLocal(raw as unknown as DemoDb);
}

function readLegacyFile(): DemoDb | null {
    const candidates = [file(LEGACY_MAIN), file(LEGACY_NEXT)].filter((candidate) => candidate.exists);
    if (candidates.length === 0) return null;

    let failure: unknown = null;
    for (const candidate of candidates) {
        try {
            return parseLocal(candidate.textSync());
        } catch (error) {
            failure = error;
        }
    }
    throw failure instanceof LocalStoreError
        ? failure
        : new LocalStoreError('the clinic file could not be read');
}

function moveLegacyFile(): DemoDb | null {
    const legacy = readLegacyFile();
    if (!legacy) return null;
    replaceStore(legacy, null);

    const main = file(LEGACY_MAIN);
    const next = file(LEGACY_NEXT);
    if (main.exists) main.moveSync(file(LEGACY_MOVED), { overwrite: true });
    else if (next.exists) next.moveSync(file(LEGACY_MOVED), { overwrite: true });
    if (next.exists) next.delete();
    const stamp = file(LEGACY_EXPORTED);
    if (stamp.exists) stamp.delete();
    return legacy;
}

function read(): DemoDb | null {
    return readStore() ?? moveLegacyFile();
}

export function commitLocal(): void {
    const database = store();
    const rows = rowsOf(getDb());
    const changed = [...rows.entries()].filter(([key, row]) => onFile.get(key)?.json !== row.json);
    const removed = [...onFile.entries()].filter(([key]) => !rows.has(key));
    if (changed.length === 0 && removed.length === 0) return;

    database.withTransactionSync(() => {
        for (const [, row] of removed) {
            database.runSync('DELETE FROM clinic_rows WHERE tbl = ? AND id = ?', [row.tbl, row.id]);
        }
        for (const [, row] of changed) insertRow(database, row);
        setDirty(database, true);
    });
    onFile = rows;
}

function readInstant(key: string): Date | null {
    const value = readMeta(key);
    if (!value) return null;
    const at = new Date(value);
    return Number.isNaN(at.getTime()) ? null : at;
}

export function readDriveMeta(): { lastBackupAt: Date | null; dirty: boolean } {
    return { lastBackupAt: readInstant(DRIVE_BACKUP_AT), dirty: isDirty(readMeta(DRIVE_DIRTY)) };
}

export function takeDriveDirty(): void {
    setDirty(store(), false);
}

export function driveDirtyStamp(): string | null {
    return readMeta(DRIVE_DIRTY);
}

export function clearDriveDirtyIf(stamp: string | null): void {
    if (readMeta(DRIVE_DIRTY) === stamp) setDirty(store(), false);
}

export function noteDriveDirty(): void {
    setDirty(store(), true);
}

export function writeDriveBackupAt(at: Date): void {
    writeMeta(store(), DRIVE_BACKUP_AT, at.toISOString());
    noteLastDriveBackupAt(at);
}

export function openLocalDb(): void {
    const stored = read();
    hydrateVault();
    noteLastDriveBackupAt(readInstant(DRIVE_BACKUP_AT));
    noteDriveUnsaved(isDirty(readMeta(DRIVE_DIRTY)));
    if (stored) {
        setDb(stored, 'local');
        return;
    }
    const fresh = freshLocalDb();
    replaceStore(fresh, null);
    setDb(fresh, 'local');
}

export function rollbackLocal(): void {
    setDb(read() ?? freshLocalDb(), 'local');
}

export function clinicSnapshot(db: DemoDb, exportedAt: Date): Uint8Array {
    return snapshotOf(rowsOf(db).values(), exportedAt);
}

export function storeSnapshot(exportedAt: Date): Uint8Array {
    return snapshotOf(store().getAllSync<StoredRow>(LOCAL_CLINIC_ROWS_SQL), exportedAt);
}

export function storeHasRecords(): boolean {
    return hasClinicRecords(store());
}

function snapshotOf(rows: Iterable<StoredRow>, exportedAt: Date): Uint8Array {
    const snapshot = sqlite().openDatabaseSync(':memory:');
    try {
        snapshot.execSync(LOCAL_CLINIC_TABLES_SQL);
        snapshot.withTransactionSync(() => {
            for (const row of rows) insertRow(snapshot, row);
            const meta = [
                ['format', LOCAL_CLINIC_FORMAT],
                ['version', String(LOCAL_CLINIC_VERSION)],
                [EXPORTED_AT, exportedAt.toISOString()],
            ];
            for (const [key, value] of meta) {
                snapshot.runSync('INSERT INTO clinic_meta (key, value) VALUES (?, ?)', [
                    key as string,
                    value as string,
                ]);
            }
        });
        return gzipSync(snapshot.serializeSync());
    } finally {
        snapshot.closeSync();
    }
}

function readClinicSnapshot(gzipped: Uint8Array): { db: DemoDb; exportedAt: Date | null } {
    const bytes = inflateSnapshot(gzipped);
    let file: unknown;
    try {
        const snapshot = sqlite().deserializeDatabaseSync(bytes);
        try {
            file = assembleLocalClinicFile(
                snapshot.getAllSync<StoredRow>(LOCAL_CLINIC_ROWS_SQL),
                snapshot.getAllSync<{ key: string; value: string }>(LOCAL_CLINIC_META_SQL),
            );
        } finally {
            snapshot.closeSync();
        }
    } catch {
        throw new LocalStoreError('the clinic file is not readable');
    }
    return readLocalFile(file, true);
}

export interface PickedClinic {
    db: DemoDb;
    exportedAt: Date | null;
    replaces: boolean;
    // The recovery code that opened a sealed backup; the phone takes it on when it opens the clinic.
    code: string | null;
}

function wouldReplace(): boolean {
    try {
        const current = read();
        return current !== null && hasRecords(current);
    } catch {
        return true;
    }
}

/** A sealed backup this phone cannot open on its own: `needed` asks for its code, `wrong` was given one that does not open it. */
export class RecoveryCodeError extends Error {
    constructor(readonly kind: 'needed' | 'wrong') {
        super(
            kind === 'needed' ? 'the backup needs its recovery code' : 'that code does not open the backup',
        );
    }
}

function unsealBackup(bytes: Uint8Array, typed?: string): { gzipped: Uint8Array; code: string | null } {
    if (!isEnvelope(bytes)) return { gzipped: bytes, code: null };
    let code: string | null;
    if (typed === undefined) {
        code = readVault()?.code ?? null;
        if (!code) throw new RecoveryCodeError('needed');
    } else {
        const secret = parseRecoveryCode(typed);
        if (!secret) throw new RecoveryCodeError('wrong');
        code = formatRecoveryCode(secret);
    }
    try {
        return { gzipped: openEnvelope(bytes, keysOf(code).backup), code };
    } catch (error) {
        if (error instanceof EnvelopeKeyError)
            throw new RecoveryCodeError(typed === undefined ? 'needed' : 'wrong');
        throw error;
    }
}

/** Reads a backup: a sealed one with this phone's code, or with `code` typed in for another clinic. */
export function pickedFromSnapshot(bytes: Uint8Array, code?: string): PickedClinic {
    const unsealed = unsealBackup(bytes, code);
    const { db, exportedAt } = readClinicSnapshot(unsealed.gzipped);
    return { db, exportedAt, replaces: wouldReplace(), code: unsealed.code };
}

export function openClinicFile(picked: PickedClinic): void {
    keepAside();
    if (picked.code && picked.code !== readVault()?.code)
        switchStore(picked.db, picked.exportedAt, picked.code);
    else replaceStore(picked.db, picked.exportedAt);
    setDb(picked.db, 'local');
}

function keepAside(): void {
    let text: string | null = null;
    try {
        const current = read();
        if (current) text = serializeLocal(current);
    } catch {
        const legacy = file(LEGACY_MAIN);
        if (legacy.exists) text = legacy.textSync();
    }
    const vault = readVault();
    if (text === null || !vault) return;
    file(REPLACED).write(sealEnvelope(new TextEncoder().encode(text), vault.keys.backup, randomIv()));
}
