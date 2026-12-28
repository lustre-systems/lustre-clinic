import { useCallback, useRef } from 'react';

export type AfterSheet = {
    after: (run: () => void) => void;
    closed: () => void;
};

/** `now`: the panel is beside the list rather than a sheet, so there is no closing to wait for. */
export function useAfterSheet(now = false): AfterSheet {
    const immediate = useRef(now);
    immediate.current = now;
    const pending = useRef<(() => void) | null>(null);

    const after = useCallback((run: () => void) => {
        if (immediate.current) run();
        else pending.current = run;
    }, []);

    const closed = useCallback(() => {
        const run = pending.current;
        pending.current = null;
        run?.();
    }, []);

    return { after, closed };
}
