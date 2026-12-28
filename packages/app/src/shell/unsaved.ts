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

/** One entry per field, so late-arriving data can move its own fields and leave the rest. */
export function fieldsOf(draft: unknown): string[] {
    return (Array.isArray(draft) ? draft : [draft]).map((field) => JSON.stringify(field) ?? '');
}

/** What the form counts as untouched once late data has landed: only the fields that changed as it landed. */
export function reseeded(opened: string[], before: string[], now: string[]): string[] {
    return now.map((field, i) => (field === before[i] ? (opened[i] ?? field) : field));
}

export const UNSAVED_COPY = 'Save this page or go back first';

/**
 * Beside a list, a half-filled form no longer covers the rows that would
 * replace it. While `draft` differs from what the form opened with, or a write
 * is running, those rows refuse the tap. `ready` turns true once late-arriving
 * data has been seeded into the draft, which is not the user's edit, though
 * anything typed while it loaded still is.
 */
export function useUnsaved(draft: unknown, { ready = true, busy = false } = {}): void {
    const guard = useContext(UnsavedContext);
    const now = fieldsOf(draft);
    const opened = useRef({ ready, fields: now });
    const before = useRef(now);
    if (opened.current.ready !== ready) {
        opened.current = { ready, fields: reseeded(opened.current.fields, before.current, now) };
    }
    before.current = now;
    const holding = busy || now.some((field, i) => field !== opened.current.fields[i]);

    useEffect(() => {
        if (!guard || !holding) return;
        return guard.hold();
    }, [guard, holding]);
}

export function useUnsavedGuard(): () => boolean {
    const guard = useContext(UnsavedContext);
    return () => guard?.held() ?? false;
}
