import { describe, expect, test } from 'bun:test';
import { randomBytes } from 'node:crypto';
import { openEnvelope, sealEnvelope } from '@lustre/shared';
import { decrypt, encrypt } from '../src/backup/crypto.ts';

// The phone seals backups with @noble/ciphers and the server with node:crypto; the format is one.
describe('one envelope on the phone and the server', () => {
    const key = randomBytes(32);
    const plain = new TextEncoder().encode('a clinic snapshot');

    test('the server opens what the phone sealed', () => {
        expect(new Uint8Array(decrypt(sealEnvelope(plain, key, randomBytes(12)), key))).toEqual(plain);
    });

    test('the phone opens what the server sealed', () => {
        expect(openEnvelope(new Uint8Array(encrypt(plain, key)), key)).toEqual(plain);
    });
});
