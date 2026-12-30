export type ScreenWindow = { width: number; scale: number };

const SAME_WIDTH = 1;

/**
 * Counts the times the app has settled on another screen, as when a foldable
 * opens or closes. JS hears of the new window and of the new root layout in
 * either order, seconds apart on a slow phone, and anything measured between
 * the two is wrong, so a change counts once both agree.
 */
export function createScreenChanges(start: ScreenWindow) {
    let current = start;
    let settled = start;
    let rootWidth = start.width;
    let count = 0;
    let changing = false;
    const listeners = new Set<() => void>();

    function settle() {
        if (Math.abs(rootWidth - current.width) >= SAME_WIDTH) {
            changing = true;
            return;
        }
        const sameWidth = Math.abs(settled.width - current.width) < SAME_WIDTH;
        // A fold undone halfway ends where it began, and still has to be heard.
        if (!changing && sameWidth && settled.scale === current.scale) return;
        changing = false;
        settled = current;
        count += 1;
        for (const listener of listeners) listener();
    }

    return {
        windowChanged(next: ScreenWindow) {
            current = next;
            settle();
        },
        rootLaidOut(width: number) {
            rootWidth = width;
            settle();
        },
        count: () => count,
        subscribe(listener: () => void): () => void {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
    };
}
