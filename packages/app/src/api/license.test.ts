import { describe, expect, it } from 'bun:test';
import { licenseRefusalIn, noteLicenseRefusal, onLicenseRefusal } from './license';

function failure(appCode: string) {
    return { error: { data: { appCode, httpStatus: 403 } } };
}

describe('licenseRefusalIn', () => {
    it('reads a single refused call', () => {
        expect(licenseRefusalIn(failure('LICENSE_REQUIRED'))).toBe('required');
        expect(licenseRefusalIn(failure('LICENSE_EXPIRED'))).toBe('expired');
        expect(licenseRefusalIn(failure('ROLE_FORBIDDEN'))).toBeNull();
    });

    it('lets a missing license win over an ended one in a batch', () => {
        expect(
            licenseRefusalIn([failure('LICENSE_EXPIRED'), { result: {} }, failure('LICENSE_REQUIRED')]),
        ).toBe('required');
        expect(licenseRefusalIn([{ result: {} }, failure('LICENSE_EXPIRED')])).toBe('expired');
    });

    it('ignores bodies that are not tRPC errors', () => {
        expect(licenseRefusalIn(null)).toBeNull();
        expect(licenseRefusalIn('Forbidden')).toBeNull();
    });
});

describe('onLicenseRefusal', () => {
    it('tells every listener until it unsubscribes', () => {
        const heard: string[] = [];
        const stop = onLicenseRefusal((refusal) => heard.push(refusal));
        noteLicenseRefusal('required');
        stop();
        noteLicenseRefusal('expired');
        expect(heard).toEqual(['required']);
    });
});
