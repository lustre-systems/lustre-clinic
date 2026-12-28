// biome-ignore lint/style/noRestrictedImports: registers with the tab's guard, which a tap in the other pane reads from outside this tree
import { createContext, useContext, useEffect, useRef } from 'react';

export type UnsavedGuard = {
    hold(): () => void;
    held(): boolean;
};

export function createUnsavedGuard(): UnsavedGuard {
    const holders = new Set<symbol>();
    return {
        hold() {
            const holder = Symbol('unsaved');
            holders.add(holder);
            return () => {
                holders.delete(holder);
            };
        },
        held: () => holders.size > 0,
    };
}

export const UnsavedContext = createContext<UnsavedGuard | null>(null);

export const UNSAVED_COPY = 'Save this page or go back first';

/**
 * Beside a list, a half-filled form no longer covers the rows that would
 * replace it. While `draft` differs from what the form opened with, or a write
 * is running, those rows refuse the tap. `ready` turns true once late-arriving
 * data has been seeded into the draft, which is not the user's edit.
 */
export function useUnsaved(draft: unknown, { ready = true, busy = false } = {}): void {
    const guard = useContext(UnsavedContext);
    const now = JSON.stringify(draft);
    const opened = useRef({ ready, draft: now });
    if (opened.current.ready !== ready) opened.current = { ready, draft: now };
    const holding = busy || now !== opened.current.draft;

    useEffect(() => {
        if (!guard || !holding) return;
        return guard.hold();
    }, [guard, holding]);
}

export function useUnsavedGuard(): () => boolean {
    const guard = useContext(UnsavedContext);
    return () => guard?.held() ?? false;
}
