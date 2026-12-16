import { describe, expect, it } from 'bun:test';
import type { LicenseStatus } from '@lustre/shared';
import { daysAfterToday, licenseLine, longDate, shortDate } from './format';

const t = (copy: string, vars?: Record<string, string | number>) =>
    copy.replace(/\{(\w+)\}/g, (_, name: string) => String(vars?.[name] ?? ''));

function status(over: Partial<LicenseStatus>): LicenseStatus {
    return {
        state: 'active',
        until: '2026-12-28',
        clinicId: 'LC-4F9A',
        clinicName: 'Smile Clinic',
        daysLeft: 13,
        enforced: true,
        history: [],
        ...over,
    };
}

describe('license dates', () => {
    it('counts the days after today, as the banner shows them', () => {
        expect(daysAfterToday(13)).toBe(12);
        expect(daysAfterToday(1)).toBe(0);
        expect(daysAfterToday(0)).toBe(0);
    });

    it('formats the end date short and long', () => {
        expect(shortDate('2026-12-28')).toBe('28 Dec');
        expect(longDate('2027-01-05')).toBe('5 Jan 2027');
    });

    it('sums the license up for the Settings row', () => {
        expect(licenseLine(status({}), t)).toBe('Active until 28 Dec 2026');
        expect(licenseLine(status({ state: 'expired' }), t)).toBe('Ended 28 Dec 2026');
        expect(licenseLine(status({ state: 'missing', until: null, daysLeft: null }), t)).toBe(
            'Not activated yet',
        );
    });
});
