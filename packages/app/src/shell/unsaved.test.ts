import { describe, expect, test } from 'bun:test';
import { createUnsavedGuard } from './unsaved';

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
