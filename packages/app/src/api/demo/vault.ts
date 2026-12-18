import {
    type ClinicKeys,
    deriveClinicKeys,
    ENVELOPE_IV_BYTES,
    formatRecoveryCode,
    parseRecoveryCode,
    RECOVERY_CODE_BYTES,
} from '@lustre/shared';
import { useSyncExternalStore } from 'react';

// The clinic's recovery code lives in the phone's keystore (SecureStore). The database key and the
// backup key are derived from it, so losing the keystore entry loses nothing the code cannot rebuild.
const VAULT_KEY = 'lustre.recovery';

interface StoredVault {
    code: string;
    confirmedAt: string | null;
    // The code the store was keyed with before a switch that may not have finished.
    previous: string | null;
}

export interface Vault {
    code: string;
    keys: ClinicKeys;
    confirmed: boolean;
}

function secureStore(): typeof import('expo-secure-store') {
    return require('expo-secure-store') as typeof import('expo-secure-store');
}

function randomBytes(count: number): Uint8Array {
    const { getRandomBytes } = require('expo-crypto') as typeof import('expo-crypto');
    return getRandomBytes(count);
}

export function randomIv(): Uint8Array {
    return randomBytes(ENVELOPE_IV_BYTES);
}

function readStored(): StoredVault | null {
    try {
        const raw = secureStore().getItem(VAULT_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<StoredVault>;
        if (typeof parsed.code !== 'string' || !parseRecoveryCode(parsed.code)) return null;
        return {
            code: parsed.code,
            confirmedAt: parsed.confirmedAt ?? null,
            previous: parsed.previous ?? null,
        };
    } catch {
        return null;
    }
}

function writeStored(vault: StoredVault): void {
    secureStore().setItem(VAULT_KEY, JSON.stringify(vault));
    announce();
}

export function keysOf(code: string): ClinicKeys {
    const secret = parseRecoveryCode(code);
    if (!secret) throw new Error('not a recovery code');
    return deriveClinicKeys(secret);
}

function toVault(stored: StoredVault): Vault {
    return { code: stored.code, keys: keysOf(stored.code), confirmed: stored.confirmedAt !== null };
}

export function readVault(): Vault | null {
    const stored = readStored();
    return stored ? toVault(stored) : null;
}

export function previousCode(): string | null {
    return readStored()?.previous ?? null;
}

export function createVault(): Vault {
    const stored = {
        code: formatRecoveryCode(randomBytes(RECOVERY_CODE_BYTES)),
        confirmedAt: null,
        previous: null,
    };
    writeStored(stored);
    return toVault(stored);
}

/** Starts a switch to another clinic's code; the old one is kept until the store is rekeyed. */
export function beginSwitch(code: string): void {
    const current = readStored();
    writeStored({ code, confirmedAt: new Date().toISOString(), previous: current?.code ?? null });
}

export function finishSwitch(): void {
    const current = readStored();
    if (current?.previous) writeStored({ ...current, previous: null });
}

/** The switch never reached the store: go back to the code it is still keyed with. */
export function revertSwitch(): void {
    const current = readStored();
    if (current?.previous)
        writeStored({ code: current.previous, confirmedAt: current.confirmedAt, previous: null });
}

/** A typed code proved it opens the store, so the phone keeps it, and the doctor has it. */
export function restoreVault(code: string): void {
    writeStored({ code, confirmedAt: new Date().toISOString(), previous: null });
}

export function forgetVault(): void {
    // Synchronous, so the next open cannot still see it; an empty value reads as no vault.
    secureStore().setItem(VAULT_KEY, '');
    announce();
}

export function confirmVault(): void {
    const current = readStored();
    if (current && !current.confirmedAt) writeStored({ ...current, confirmedAt: new Date().toISOString() });
}

const listeners = new Set<() => void>();
let snapshot: { code: string | null; confirmed: boolean } = { code: null, confirmed: true };

function announce(): void {
    const stored = readStored();
    snapshot = { code: stored?.code ?? null, confirmed: stored ? stored.confirmedAt !== null : true };
    for (const listener of listeners) listener();
}

export function hydrateVault(): void {
    announce();
}

function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

/** Whether the doctor still owes the "I wrote the code down" check. */
export function useRecoveryCodeOwed(): boolean {
    const state = useSyncExternalStore(subscribe, () => snapshot);
    return state.code !== null && !state.confirmed;
}
