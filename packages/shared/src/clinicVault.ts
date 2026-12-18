import { gcm } from '@noble/ciphers/aes.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';

// A clinic kept on one phone has one secret: the recovery code the doctor writes down.
// The phone's database key and the backup key are both derived from it, so the code alone
// opens the clinic on a phone whose keystore lost the key, and every backup it made.

export const RECOVERY_CODE_BYTES = 15;
export const RECOVERY_CODE_GROUPS = 6;
const GROUP_LENGTH = 4;

// Crockford base32: no I, L, O or U, so a code read aloud or copied by hand stays unambiguous.
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const LOOKALIKES: Record<string, string> = { O: '0', I: '1', L: '1' };
const ARABIC_DIGITS = /[٠-٩]/g;

export function formatRecoveryCode(secret: Uint8Array): string {
    if (secret.length !== RECOVERY_CODE_BYTES) throw new Error('a recovery secret is 15 bytes');
    let bits = 0;
    let value = 0;
    let out = '';
    for (const byte of secret) {
        value = (value << 8) | byte;
        bits += 8;
        while (bits >= 5) {
            bits -= 5;
            out += ALPHABET[(value >>> bits) & 31];
        }
        value &= (1 << bits) - 1;
    }
    return out.match(new RegExp(`.{${GROUP_LENGTH}}`, 'g'))?.join('-') ?? out;
}

export function normalizeRecoveryCode(input: string): string {
    return input
        .replace(ARABIC_DIGITS, (digit) => String(digit.charCodeAt(0) - 0x0660))
        .toUpperCase()
        .replace(/[\s-]/g, '')
        .replace(/[OIL]/g, (letter) => LOOKALIKES[letter] ?? letter);
}

export function parseRecoveryCode(input: string): Uint8Array | null {
    const symbols = normalizeRecoveryCode(input);
    if (symbols.length !== RECOVERY_CODE_GROUPS * GROUP_LENGTH) return null;
    const secret = new Uint8Array(RECOVERY_CODE_BYTES);
    let bits = 0;
    let value = 0;
    let at = 0;
    for (const symbol of symbols) {
        const digit = ALPHABET.indexOf(symbol);
        if (digit < 0) return null;
        value = (value << 5) | digit;
        bits += 5;
        if (bits >= 8) {
            bits -= 8;
            secret[at++] = (value >>> bits) & 0xff;
            value &= (1 << bits) - 1;
        }
    }
    return secret;
}

/** The group (1-based) a doctor types back to show the code was written down. */
export function recoveryCodeGroup(code: string, group: number): string {
    return normalizeRecoveryCode(code).slice((group - 1) * GROUP_LENGTH, group * GROUP_LENGTH);
}

const SALT = new TextEncoder().encode('lustre-clinic-recovery-v1');

export interface ClinicKeys {
    database: Uint8Array;
    backup: Uint8Array;
}

export function deriveClinicKeys(secret: Uint8Array): ClinicKeys {
    const derive = (purpose: string) => hkdf(sha256, secret, SALT, new TextEncoder().encode(purpose), 32);
    return { database: derive('database'), backup: derive('backup') };
}

/** SQLCipher's raw-key form, so it uses the derived key as is rather than stretching a passphrase. */
export function sqlcipherKeyPragma(key: Uint8Array): string {
    const hex = Array.from(key, (byte) => byte.toString(16).padStart(2, '0')).join('');
    return `PRAGMA key = "x'${hex}'";`;
}

// The same envelope the server's backups use (packages/server/src/backup/crypto.ts):
// magic, 12-byte IV, AES-256-GCM ciphertext, 16-byte tag.
export const ENVELOPE_MAGIC = new TextEncoder().encode('LUSTR1');
export const ENVELOPE_IV_BYTES = 12;
const TAG_BYTES = 16;

export class EnvelopeKeyError extends Error {}

export function isEnvelope(bytes: Uint8Array): boolean {
    if (bytes.length < ENVELOPE_MAGIC.length + ENVELOPE_IV_BYTES + TAG_BYTES) return false;
    return ENVELOPE_MAGIC.every((byte, index) => bytes[index] === byte);
}

export function sealEnvelope(plaintext: Uint8Array, key: Uint8Array, iv: Uint8Array): Uint8Array {
    if (iv.length !== ENVELOPE_IV_BYTES) throw new Error('an envelope IV is 12 bytes');
    const body = gcm(key, iv).encrypt(plaintext);
    const out = new Uint8Array(ENVELOPE_MAGIC.length + iv.length + body.length);
    out.set(ENVELOPE_MAGIC);
    out.set(iv, ENVELOPE_MAGIC.length);
    out.set(body, ENVELOPE_MAGIC.length + iv.length);
    return out;
}

export function openEnvelope(envelope: Uint8Array, key: Uint8Array): Uint8Array {
    if (!isEnvelope(envelope)) throw new Error('not a lustre envelope');
    const iv = envelope.subarray(ENVELOPE_MAGIC.length, ENVELOPE_MAGIC.length + ENVELOPE_IV_BYTES);
    try {
        return gcm(key, iv).decrypt(envelope.subarray(ENVELOPE_MAGIC.length + ENVELOPE_IV_BYTES));
    } catch {
        throw new EnvelopeKeyError('the key does not open this envelope');
    }
}
