import { describe, expect, test } from 'bun:test';
import { parsePhones, switchTunnelInput } from '../server/clinics/phones.ts';
import {
    cleanDays,
    historyNote,
    isOnlyWayIn,
    type Phone,
    phoneState,
} from '../web/components/phoneTunnel.ts';

const DEVICE_ID = '01a2c8cf-02d6-727a-9235-cdb02187e321';

const PHONE: Phone = {
    deviceId: DEVICE_ID,
    label: 'Reception',
    role: 'secretary',
    enabled: true,
    joined: true,
    report: { works: true, route: 'tunnel', tailscaleApp: false },
    reportedAt: '2026-12-30T21:15:42.840Z',
    rollback: null,
    days: [],
};

const DAY = {
    day: '2026-12-30',
    worked: 200,
    failed: 0,
    offline: 0,
    fallbacks: 0,
    slowestMs: 900,
    rollbacks: 0,
};

test('the list is read past the server’s own log lines', () => {
    const output = `{"level":30,"msg":"tunnel switched"}\n${JSON.stringify([PHONE])}\n`;
    expect(parsePhones(output, 5)).toEqual({ readAt: 5, phones: [PHONE] });
});

test('a server older than the history still lists its phones', () => {
    const { rollback: _, days: __, ...older } = PHONE;
    expect(parsePhones(JSON.stringify([older]), 5).phones).toEqual([PHONE]);
});

test('nothing but a phone or "all" reaches the shell', () => {
    const accepts = (deviceId: string) =>
        switchTunnelInput.safeParse({ id: 'clinic', deviceId, on: true }).success;
    expect(accepts(DEVICE_ID)).toBe(true);
    expect(accepts('all')).toBe(true);
    expect(accepts('all; reboot')).toBe(false);
});

describe('what the operator is told about a phone', () => {
    const app = { works: true, route: 'app', tailscaleApp: true } as const;

    test('in each state', () => {
        expect(phoneState({ ...PHONE, joined: false, report: null }).label).toBe('Not ready');
        expect(phoneState({ ...PHONE, enabled: false, report: app }).label).toBe('Ready');
        expect(phoneState({ ...PHONE, report: app }).label).toBe('On, not used');
        expect(phoneState({ ...PHONE, report: { ...app, works: false } }).label).toBe('Tunnel failed');
        expect(phoneState(PHONE).label).toBe('Using the tunnel');
    });

    test('a warning only where off means cut off', () => {
        expect(isOnlyWayIn(PHONE)).toBe(true);
        expect(isOnlyWayIn({ ...PHONE, report: { ...app, route: 'tunnel' } })).toBe(false);
        expect(isOnlyWayIn({ ...PHONE, enabled: false })).toBe(false);
    });
});

describe('whether a phone can do without the Tailscale app', () => {
    test('counts clean days back to the last bad one', () => {
        const bad = { ...DAY, failed: 20 };
        expect(cleanDays({ ...PHONE, days: [DAY, DAY, bad, DAY] })).toBe(2);
        expect(cleanDays({ ...PHONE, days: [DAY, { ...DAY, rollbacks: 1 }] })).toBe(1);
    });

    test('a day it was hardly opened neither counts nor breaks the row', () => {
        const quiet = { ...DAY, worked: 3 };
        expect(cleanDays({ ...PHONE, days: [DAY, quiet, DAY] })).toBe(2);
    });

    test('says nothing for a phone that never used the tunnel', () => {
        expect(historyNote(PHONE)).toBeNull();
        expect(historyNote({ ...PHONE, days: [DAY] })).toContain('200 of 200 checks worked');
    });

    test('a rollback comes before anything else', () => {
        const rollback = { at: '2026-12-30T21:15:42.840Z', reason: 'crashed' } as const;
        expect(phoneState({ ...PHONE, enabled: false, rollback }).label).toBe('Rolled back');
    });
});
