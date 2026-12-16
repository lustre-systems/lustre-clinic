import { beforeEach, describe, expect, it, mock } from 'bun:test';

const stored = new Map<string, string>();
let readFails = false;

mock.module('@react-native-async-storage/async-storage', () => ({
    default: {
        multiGet: (keys: string[]) =>
            readFails
                ? Promise.reject(new Error('storage'))
                : Promise.resolve(keys.map((key) => [key, stored.get(key) ?? null])),
        setItem: (key: string, value: string) => Promise.resolve(void stored.set(key, value)),
    },
}));

mock.module('expo-constants', () => ({ default: { expoConfig: { version: '0.0.0' } } }));

const { createWhatsNewStore } = await import('./whatsNewStore');

beforeEach(() => {
    stored.clear();
    readFails = false;
});

describe('whatsNewStore', () => {
    it('opens nothing on a fresh install, and marks the version seen', async () => {
        const store = createWhatsNewStore('1.13.0');
        await store.loaded;
        expect(store.getSnapshot()).toEqual({ hydrated: true, versions: [], open: false });
        expect(stored.get('lustre.lastSeenWhatsNew')).toBe('1.13.0');
    });

    it('opens on a phone that was already in use, and marks it seen', async () => {
        stored.set('lustre.device', '{}');
        const store = createWhatsNewStore('1.13.0');
        await store.loaded;
        expect(store.getSnapshot()).toEqual({ hydrated: true, versions: ['1.13.0'], open: true });
        expect(stored.get('lustre.lastSeenWhatsNew')).toBe('1.13.0');
    });

    it('opens once: the next launch shows nothing', async () => {
        stored.set('lustre.role', 'doctor');
        await createWhatsNewStore('1.13.0').loaded;
        const again = createWhatsNewStore('1.13.0');
        await again.loaded;
        expect(again.getSnapshot().open).toBe(false);
    });

    it('closes on dismiss but keeps the slides for the closing sheet', async () => {
        stored.set('lustre.device', '{}');
        const store = createWhatsNewStore('1.13.0');
        await store.loaded;
        store.dismiss();
        expect(store.getSnapshot()).toEqual({ hydrated: true, versions: ['1.13.0'], open: false });
    });

    it('shows nothing when storage cannot be read', async () => {
        readFails = true;
        const store = createWhatsNewStore('1.13.0');
        await store.loaded;
        expect(store.getSnapshot().open).toBe(false);
    });
});
