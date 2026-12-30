import { describe, expect, test } from 'bun:test';
import { createScreenChanges } from './screenChanges';

const CLOSED = { width: 387.2, scale: 2.5 };
const OPEN = { width: 707.05, scale: 2.625 };

describe('createScreenChanges', () => {
    test('counts a fold once, when the window is heard of first', () => {
        const screen = createScreenChanges(CLOSED);
        screen.windowChanged(OPEN);
        expect(screen.count()).toBe(0);
        screen.rootLaidOut(707.0476);
        expect(screen.count()).toBe(1);
    });

    test('counts a fold once, when the layout comes first', () => {
        const screen = createScreenChanges(CLOSED);
        screen.rootLaidOut(OPEN.width);
        expect(screen.count()).toBe(0);
        screen.windowChanged(OPEN);
        expect(screen.count()).toBe(1);
    });

    test('waits out a size and a density that arrive apart', () => {
        const screen = createScreenChanges(CLOSED);
        screen.windowChanged({ width: 742.4, scale: 2.5 });
        screen.rootLaidOut(OPEN.width);
        expect(screen.count()).toBe(0);
        screen.windowChanged(OPEN);
        expect(screen.count()).toBe(1);
    });

    test('counts the way back to a screen seen before', () => {
        const screen = createScreenChanges(CLOSED);
        screen.windowChanged(OPEN);
        screen.rootLaidOut(OPEN.width);
        screen.windowChanged(CLOSED);
        screen.rootLaidOut(CLOSED.width);
        expect(screen.count()).toBe(2);
    });

    test('counts a fold undone before its layout came', () => {
        const screen = createScreenChanges(CLOSED);
        screen.windowChanged(OPEN);
        screen.windowChanged(CLOSED);
        screen.rootLaidOut(CLOSED.width);
        expect(screen.count()).toBe(1);
    });

    test('ignores the keyboard, which changes no width', () => {
        const screen = createScreenChanges(CLOSED);
        screen.rootLaidOut(CLOSED.width);
        screen.windowChanged({ ...CLOSED });
        expect(screen.count()).toBe(0);
    });

    test('tells listeners until they leave', () => {
        const screen = createScreenChanges(CLOSED);
        let heard = 0;
        const leave = screen.subscribe(() => {
            heard += 1;
        });
        screen.windowChanged(OPEN);
        screen.rootLaidOut(OPEN.width);
        leave();
        screen.windowChanged(CLOSED);
        screen.rootLaidOut(CLOSED.width);
        expect(heard).toBe(1);
    });
});
