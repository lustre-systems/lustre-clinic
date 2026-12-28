import { describe, expect, test } from 'bun:test';
import { createUnsavedGuard, fieldsOf, reseeded } from './unsaved';

describe('unsaved guard', () => {
    test('is free until a form holds it, and again once the form lets go', () => {
        const guard = createUnsavedGuard();
        expect(guard.held()).toBe(false);
        const release = guard.hold();
        expect(guard.held()).toBe(true);
        release();
        expect(guard.held()).toBe(false);
    });

    test('stays held while another form still has changes', () => {
        const guard = createUnsavedGuard();
        const visit = guard.hold();
        const payment = guard.hold();
        payment();
        payment();
        expect(guard.held()).toBe(true);
        visit();
        expect(guard.held()).toBe(false);
    });
});

describe('data that arrives after the form opened', () => {
    test('is not an edit, but a note typed while it loaded still is', () => {
        const opened = fieldsOf([[], '']);
        const typed = fieldsOf([[], 'call first']);
        const landed = fieldsOf([['crown'], 'call first']);
        const baseline = reseeded(opened, typed, landed);
        expect(baseline).toEqual(fieldsOf([['crown'], '']));
        expect(landed).not.toEqual(baseline);
    });

    test('leaves an untouched form clean', () => {
        const opened = fieldsOf([null, 1]);
        const landed = fieldsOf([{ name: 'A' }, 1]);
        expect(reseeded(opened, opened, landed)).toEqual(landed);
    });
});
