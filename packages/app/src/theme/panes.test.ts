import { describe, expect, test } from 'bun:test';
import { panesFor } from './panes';

describe('panesFor', () => {
    test('keeps the phone layout below 600dp, a closed foldable included', () => {
        for (const width of [320, 384, 411, 599])
            expect(panesFor(width, 900)).toEqual({
                wide: false,
                list: 0,
                bar: null,
                roomy: false,
            });
    });

    test('splits a foldable down the hinge', () => {
        expect(panesFor(690, 829).list).toBe(345);
        expect(panesFor(673, 841).list).toBe(337);
        expect(panesFor(800, 1280).list).toBe(400);
    });

    test('stops the list growing on a landscape tablet', () => {
        expect(panesFor(1280, 800).list).toBe(430);
        expect(panesFor(1920, 1200).list).toBe(430);
    });

    test('puts the tabs by the thumb on an open foldable, either way round', () => {
        expect(panesFor(690, 829).bar).toBe('side');
        expect(panesFor(829, 690).bar).toBe('side');
        expect(panesFor(852, 883).bar).toBe('side');
    });

    test('gives the card two columns only on a tablet lying down', () => {
        expect(panesFor(1280, 800).roomy).toBe(true);
        expect(panesFor(800, 1280).roomy).toBe(false);
        expect(panesFor(690, 829).roomy).toBe(false);
    });

    test('puts the tabs along the bottom on a tablet', () => {
        expect(panesFor(800, 1280).bar).toBe('bottom');
        expect(panesFor(1280, 800).bar).toBe('bottom');
        expect(panesFor(1180, 820).bar).toBe('bottom');
    });
});
