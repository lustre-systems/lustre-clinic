import type { KeyObject } from 'node:crypto';
import { publicKeyFromRaw } from './license.code.ts';

// The matching private key lives only on the issuer's machine (`bun license keygen`).
const ISSUER_PUBLIC_KEY = 'c0fSwGQolwpyrYp-FFJc6cqxgQloBHp2HVGRx9aMEyU';

let verifyingKey: KeyObject = publicKeyFromRaw(ISSUER_PUBLIC_KEY);

export function licenseVerifyingKey(): KeyObject {
    return verifyingKey;
}

export function useLicenseVerifyingKey(raw: string): void {
    verifyingKey = publicKeyFromRaw(raw);
}
