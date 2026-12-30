export interface Point {
    x: number;
    y: number;
}

/** The middle of the element with this testID in a `uiautomator dump`, or null when it is not on screen. */
export function findElement(dump: string, testId: string): Point | null {
    for (const [node] of dump.matchAll(/<node [^>]*>/g)) {
        if (!node.includes(`resource-id="${testId}"`)) continue;
        const bounds = /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(node);
        if (!bounds) continue;
        const [left = 0, top = 0, right = 0, bottom = 0] = bounds.slice(1).map(Number);
        return { x: Math.round((left + right) / 2), y: Math.round((top + bottom) / 2) };
    }
    return null;
}
