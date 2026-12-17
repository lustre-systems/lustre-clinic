import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { useSyncExternalStore } from 'react';
import { planLaunch } from '../screens/settings/data/whatsNew';

const SEEN_KEY = 'lustre.lastSeenWhatsNew';

// Any of these means the phone was in use before this launch. Read at import, before setup can write them.
const IN_USE_KEYS = ['lustre.device', 'lustre.demo.device', 'lustre.local.device', 'lustre.role'];

export interface WhatsNewState {
    hydrated: boolean;
    versions: readonly string[];
    open: boolean;
}

export function createWhatsNewStore(current: string | null) {
    let state: WhatsNewState = { hydrated: false, versions: [], open: false };
    const listeners = new Set<() => void>();
    let unsaved: string | null = null;

    function emit(next: WhatsNewState): void {
        state = next;
        for (const listener of listeners) listener();
    }

    async function load(): Promise<void> {
        const entries = await AsyncStorage.multiGet([SEEN_KEY, ...IN_USE_KEYS]).catch(() => null);
        if (entries === null || current === null) {
            emit({ hydrated: true, versions: [], open: false });
            return;
        }
        const stored = new Map(entries);
        const plan = planLaunch({
            current,
            seen: stored.get(SEEN_KEY) ?? null,
            upgraded: IN_USE_KEYS.some((key) => stored.get(key)),
        });
        unsaved = plan.seen !== stored.get(SEEN_KEY) ? plan.seen : null;
        emit({ hydrated: true, versions: plan.versions, open: plan.versions.length > 0 });
        if (plan.versions.length === 0) await markSeen();
    }

    async function markSeen(): Promise<void> {
        const seen = unsaved;
        unsaved = null;
        if (seen !== null) await AsyncStorage.setItem(SEEN_KEY, seen).catch(() => undefined);
    }

    const loaded = load();

    return {
        loaded,
        subscribe(listener: () => void): () => void {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
        getSnapshot: (): WhatsNewState => state,
        markSeen,
        dismiss(): void {
            emit({ ...state, open: false });
        },
    };
}

const store = createWhatsNewStore(Constants.expoConfig?.version ?? null);

export function useLaunchWhatsNew(): WhatsNewState {
    return useSyncExternalStore(store.subscribe, store.getSnapshot);
}

export function markLaunchWhatsNewSeen(): void {
    void store.markSeen();
}

export function dismissLaunchWhatsNew(): void {
    store.dismiss();
}
