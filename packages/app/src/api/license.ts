import { ERROR_CODE } from '@lustre/shared';

export type LicenseRefusal = 'required' | 'expired';

export function licenseRefusalIn(body: unknown): LicenseRefusal | null {
    const entries = Array.isArray(body) ? body : [body];
    let found: LicenseRefusal | null = null;
    for (const entry of entries) {
        const code = (entry as { error?: { data?: { appCode?: unknown } } } | null)?.error?.data?.appCode;
        if (code === ERROR_CODE.LICENSE_REQUIRED) return 'required';
        if (code === ERROR_CODE.LICENSE_EXPIRED) found = 'expired';
    }
    return found;
}

const listeners = new Set<(refusal: LicenseRefusal) => void>();

export function onLicenseRefusal(listener: (refusal: LicenseRefusal) => void): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

export function noteLicenseRefusal(refusal: LicenseRefusal): void {
    for (const listener of listeners) listener(refusal);
}
