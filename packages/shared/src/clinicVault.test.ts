import { describe, expect, it } from 'bun:test';
import {
    deriveClinicKeys,
    EnvelopeKeyError,
    formatRecoveryCode,
    isEnvelope,
    normalizeRecoveryCode,
    openEnvelope,
    parseRecoveryCode,
    RECOVERY_CODE_BYTES,
    recoveryCodeGroup,
    sealEnvelope,
    sqlcipherKeyPragma,
} from './clinicVault.ts';

const secret = Uint8Array.from({ length: RECOVERY_CODE_BYTES }, (_, index) => index * 17 + 3);
const iv = new Uint8Array(12).fill(7);

describe('recovery code', () => {
    it('is six groups of four that read back to the same secret', () => {
        const code = formatRecoveryCode(secret);
        expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){5}$/);
        expect(parseRecoveryCode(code)).toEqual(secret);
    });

    it('forgives case, spaces, missing dashes, look-alike letters and Arabic digits', () => {
        const code = formatRecoveryCode(secret);
        const typed = code.toLowerCase().replace(/-/g, ' ').replace(/0/g, 'o').replace(/1/g, 'l');
        expect(parseRecoveryCode(typed)).toEqual(secret);
        const arabic = code.replace(/[0-9]/g, (digit) => String.fromCharCode(0x0660 + Number(digit)));
        expect(parseRecoveryCode(arabic)).toEqual(secret);
    });

    it('refuses a code of the wrong length or with a letter it never uses', () => {
        const code = normalizeRecoveryCode(formatRecoveryCode(secret));
        expect(parseRecoveryCode(code.slice(1))).toBeNull();
        expect(parseRecoveryCode(`${code.slice(1)}U`)).toBeNull();
    });

    it('gives back one group for the written-down check', () => {
        const code = formatRecoveryCode(secret);
        expect(recoveryCodeGroup(code, 3)).toBe(code.split('-')[2] as string);
    });
});

describe('clinic keys', () => {
    it('derives a separate 32-byte key for the database and for backups, the same every time', () => {
        const keys = deriveClinicKeys(secret);
        expect(keys.database).toHaveLength(32);
        expect(keys.backup).toHaveLength(32);
        expect(keys.database).not.toEqual(keys.backup);
        expect(deriveClinicKeys(secret)).toEqual(keys);
    });

    it('hands SQLCipher the raw key, not a passphrase', () => {
        expect(sqlcipherKeyPragma(new Uint8Array(32).fill(0xab))).toBe(
            `PRAGMA key = "x'${'ab'.repeat(32)}'";`,
        );
    });
});

describe('envelope', () => {
    const { backup } = deriveClinicKeys(secret);
    const plain = new TextEncoder().encode('the clinic');

    it('opens with the key that sealed it', () => {
        const sealed = sealEnvelope(plain, backup, iv);
        expect(isEnvelope(sealed)).toBe(true);
        expect(openEnvelope(sealed, backup)).toEqual(plain);
    });

    it('refuses another key, and a file that was changed', () => {
        const sealed = sealEnvelope(plain, backup, iv);
        expect(() => openEnvelope(sealed, deriveClinicKeys(new Uint8Array(15)).backup)).toThrow(
            EnvelopeKeyError,
        );
        const changed = sealed.slice();
        changed[changed.length - 1] = (changed[changed.length - 1] as number) ^ 1;
        expect(() => openEnvelope(changed, backup)).toThrow(EnvelopeKeyError);
    });

    it('does not take a gzip file for an envelope', () => {
        expect(isEnvelope(new Uint8Array([0x1f, 0x8b, ...new Uint8Array(40)]))).toBe(false);
    });
});
