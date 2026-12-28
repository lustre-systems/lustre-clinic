// biome-ignore lint/style/noRestrictedImports: registers with the shell, which draws the tabs outside this tree
import { createContext, useContext, useEffect } from 'react';
import { usePaneVisible } from './paneVisible';

/** Called with +1 when a page wants the floating tabs out of its way, and -1 when it is done. */
export const TabsHiddenContext = createContext<(by: 1 | -1) => void>(() => {});

/** A page with a way back takes the whole card, so the floating tabs step aside until it is saved or left. */
export function useHideTabs(on = true): void {
    const move = useContext(TabsHiddenContext);
    const visible = usePaneVisible();
    const hiding = on && visible;

    useEffect(() => {
        if (!hiding) return;
        move(1);
        return () => move(-1);
    }, [hiding, move]);
}
