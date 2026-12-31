import { describe, expect, test } from 'bun:test';
import { parsePhones, switchTunnelInput } from '../server/clinics/phones.ts';
import { isOnlyWayIn, type Phone, phoneState } from '../web/components/phoneTunnel.ts';

const DEVICE_ID = '01a2c8cf-02d6-727a-9235-cdb02187e321';

const PHONE: Phone = {
    deviceId: DEVICE_ID,
    label: 'Reception',
    role: 'secretary',
    enabled: true,
    joined: true,
    report: { works: true, route: 'tunnel', tailscaleApp: false },
    reportedAt: '2026-12-30T21:15:42.840Z',
};

test('the list is read past the server’s own log lines', () => {
    const output = `{"level":30,"msg":"tunnel switched"}\n${JSON.stringify([PHONE])}\n`;
    expect(parsePhones(output, 5)).toEqual({ readAt: 5, phones: [PHONE] });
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
