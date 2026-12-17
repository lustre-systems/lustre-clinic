import { createPrivateKey, createPublicKey, type KeyObject, sign, verify } from 'node:crypto';
import { groupLicenseCode, LICENSE_CODE_ALPHABET, normalizeLicenseCode } from '@lustre/shared';

export interface LicenseClaims {
    clinicId: string;
    until: string;
    issuedAt: Date;
}

const FORMAT = 1;
const HEADER = 8;
const SIGNATURE = 64;
const DAY_MS = 86_400_000;
const MAX_CLINIC_ID = 32;
const CLINIC_ID = /^[A-Z0-9-]{1,32}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function encodeBase32(bytes: Uint8Array): string {
    let out = '';
    let buffer = 0;
    let bits = 0;
    for (const byte of bytes) {
        buffer = (buffer << 8) | byte;
        bits += 8;
        while (bits >= 5) {
            bits -= 5;
            out += LICENSE_CODE_ALPHABET[(buffer >> bits) & 31];
        }
        buffer &= (1 << bits) - 1;
    }
    if (bits > 0) out += LICENSE_CODE_ALPHABET[(buffer << (5 - bits)) & 31];
    return out;
}

function decodeBase32(text: string): Uint8Array | null {
    const out: number[] = [];
    let buffer = 0;
    let bits = 0;
    for (const char of text) {
        const value = LICENSE_CODE_ALPHABET.indexOf(char);
        if (value === -1) return null;
        buffer = (buffer << 5) | value;
        bits += 5;
        if (bits >= 8) {
            bits -= 8;
            out.push((buffer >> bits) & 255);
        }
        buffer &= (1 << bits) - 1;
    }
    return bits >= 5 || buffer !== 0 ? null : Uint8Array.from(out);
}

function dayNumber(date: string): number | null {
    if (!DATE.test(date)) return null;
    const ms = Date.parse(`${date}T00:00:00Z`);
    if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== date) return null;
    const day = ms / DAY_MS;
    return day >= 0 && day <= 0xffff ? day : null;
}

function claimBytes(claims: LicenseClaims): Uint8Array {
    const day = dayNumber(claims.until);
    if (day === null) throw new Error(`until must be a YYYY-MM-DD date, got "${claims.until}"`);
    if (!CLINIC_ID.test(claims.clinicId)) throw new Error(`clinic ID "${claims.clinicId}" is not valid`);
    const id = new TextEncoder().encode(claims.clinicId);
    const bytes = new Uint8Array(HEADER + id.length);
    const view = new DataView(bytes.buffer);
    view.setUint8(0, FORMAT);
    view.setUint16(1, day);
    view.setUint32(3, Math.floor(claims.issuedAt.getTime() / 1000));
    view.setUint8(7, id.length);
    bytes.set(id, HEADER);
    return bytes;
}

function claimsOf(bytes: Uint8Array): LicenseClaims | null {
    if (bytes.length < HEADER + 1) return null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const length = view.getUint8(7);
    if (view.getUint8(0) !== FORMAT || length > MAX_CLINIC_ID || bytes.length !== HEADER + length)
        return null;
    const clinicId = new TextDecoder().decode(bytes.subarray(HEADER));
    if (!CLINIC_ID.test(clinicId)) return null;
    return {
        clinicId,
        until: new Date(view.getUint16(1) * DAY_MS).toISOString().slice(0, 10),
        issuedAt: new Date(view.getUint32(3) * 1000),
    };
}

export function publicKeyFromRaw(raw: string): KeyObject {
    return createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: raw }, format: 'jwk' });
}

export function rawPublicKey(privateKeyPem: string): string {
    const jwk = createPublicKey(createPrivateKey(privateKeyPem)).export({ format: 'jwk' });
    if (typeof jwk.x !== 'string') throw new Error('not an Ed25519 key');
    return jwk.x;
}

export function signLicense(claims: LicenseClaims, privateKeyPem: string): string {
    const payload = claimBytes(claims);
    const signature = sign(null, payload, createPrivateKey(privateKeyPem));
    const bytes = new Uint8Array(payload.length + SIGNATURE);
    bytes.set(payload);
    bytes.set(signature, payload.length);
    return groupLicenseCode(encodeBase32(bytes));
}

export function readLicense(code: string, publicKey: KeyObject): LicenseClaims | null {
    const body = normalizeLicenseCode(code);
    const bytes = body === null ? null : decodeBase32(body);
    if (!bytes || bytes.length <= SIGNATURE) return null;
    const payload = bytes.subarray(0, bytes.length - SIGNATURE);
    const signature = bytes.subarray(bytes.length - SIGNATURE);
    if (!verify(null, payload, publicKey, signature)) return null;
    return claimsOf(payload);
}
