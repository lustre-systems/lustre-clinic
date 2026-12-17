import { describe, expect, it } from 'bun:test';
import type { LicenseStatus } from '@lustre/shared';
import {
    extendsLicense,
    licenseGate,
    licenseNotice,
    needsAppUpdate,
    termUsed,
    writesPaused,
} from './license';

function status(over: Partial<LicenseStatus> = {}): LicenseStatus {
    return {
        state: 'active',
        until: '2026-12-28',
        clinicId: 'LC-4F9A',
        clinicName: 'Smile Clinic',
        daysLeft: 12,
        enforced: true,
        history: [],
        ...over,
    };
}

describe('needsAppUpdate', () => {
    it('compares every part of the version', () => {
        expect(needsAppUpdate('1.13.0', '2.0.0')).toBe(true);
        expect(needsAppUpdate('2.0.0', '2.0.1')).toBe(true);
        expect(needsAppUpdate('2.1.0', '2.0.9')).toBe(false);
        expect(needsAppUpdate('2.0.0', '2.0.0')).toBe(false);
    });

    it('never blocks on a version it cannot read', () => {
        expect(needsAppUpdate('1.0.0', 'dev')).toBe(false);
        expect(needsAppUpdate(null, '2.0.0')).toBe(false);
        expect(needsAppUpdate('1.0.0', undefined)).toBe(false);
    });
});

describe('licenseGate', () => {
    const base = { app: '2.0.0', minApp: '2.0.0', extendsLicense: true };

    it('locks the doctor and makes the desk wait when there is no license', () => {
        expect(
            licenseGate({ ...base, status: status({ state: 'missing', until: null, daysLeft: null }) }),
        ).toBe('lock');
        expect(
            licenseGate({
                ...base,
                extendsLicense: false,
                status: status({ state: 'missing', until: null, daysLeft: null }),
            }),
        ).toBe('waiting');
    });

    it('shows nothing while licensing is switched off', () => {
        expect(licenseGate({ ...base, status: status({ state: 'missing', enforced: false }) })).toBe('none');
    });

    it('asks for the update even while licensing is off', () => {
        expect(licenseGate({ ...base, app: '1.13.0', status: status({ enforced: false }) })).toBe('update');
    });

    it('reads a minimum version written with leading zeros', () => {
        expect(licenseGate({ ...base, app: '1.0.0', minApp: '02.0.0', status: status() })).toBe('update');
        expect(licenseGate({ ...base, app: '2.0.0', minApp: '02.0.0', status: status() })).toBe('none');
    });

    it('puts the update screen before the lock', () => {
        expect(licenseGate({ ...base, app: '1.13.0', status: status({ state: 'missing' }) })).toBe('update');
    });

    it('never locks an expired or ending license', () => {
        expect(licenseGate({ ...base, status: status({ state: 'expired' }) })).toBe('none');
        expect(licenseGate({ ...base, status: status({ state: 'ending' }) })).toBe('none');
        expect(licenseGate({ ...base, status: undefined })).toBe('none');
    });
});

describe('licenseNotice', () => {
    it('counts down while ending and goes view-only once expired', () => {
        expect(licenseNotice(status({ state: 'ending', daysLeft: 12 }))).toEqual({
            kind: 'ending',
            daysLeft: 12,
            until: '2026-12-28',
        });
        expect(licenseNotice(status({ state: 'expired', daysLeft: 0 }))).toEqual({
            kind: 'expired',
            until: '2026-12-28',
        });
        expect(licenseNotice(status({ state: 'active' }))).toBeNull();
        expect(licenseNotice(status({ state: 'expired', enforced: false }))).toBeNull();
    });

    it('pauses writes only when expired and enforced', () => {
        expect(writesPaused(status({ state: 'expired' }))).toBe(true);
        expect(writesPaused(status({ state: 'expired', enforced: false }))).toBe(false);
        expect(writesPaused(status({ state: 'ending' }))).toBe(false);
        expect(writesPaused(null)).toBe(false);
    });
});

describe('extendsLicense', () => {
    it('lets the doctor and admin phones extend, not the desk', () => {
        expect(extendsLicense('admin', 'secretary')).toBe(true);
        expect(extendsLicense('doctor', 'doctor')).toBe(true);
        expect(extendsLicense('secretary', 'secretary')).toBe(false);
        expect(extendsLicense(null, 'doctor')).toBe(true);
    });
});

describe('termUsed', () => {
    it('measures the term from the last activation', () => {
        const extended = status({
            until: '2026-12-10',
            history: [{ at: '2026-12-01T09:00:00.000Z', until: '2026-12-10', kind: 'extended' }],
        });
        expect(termUsed(extended, '2026-12-01')).toBe(0);
        expect(termUsed(extended, '2026-12-06')).toBe(0.5);
        expect(termUsed(extended, '2027-01-01')).toBe(1);
        expect(termUsed(status(), '2026-12-16')).toBe(0);
    });
});
