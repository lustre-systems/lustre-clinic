import { describe, expect, test } from 'bun:test';
import {
    type Bump,
    formatVersion,
    isAboveAll,
    nextVersion,
    parseVersion,
    tagFor,
    type Version,
} from './releaseVersion';

const v = (text: string): Version => {
    const parsed = parseVersion(text);
    if (!parsed) throw new Error(`not a version: ${text}`);
    return parsed;
};

describe('parseVersion', () => {
    test('reads a version with or without the tag prefix', () => {
        expect(parseVersion('1.4.2')).toEqual({ major: 1, minor: 4, patch: 2 });
        expect(parseVersion('v10.0.13')).toEqual({ major: 10, minor: 0, patch: 13 });
    });

    test('refuses anything that is not three plain numbers', () => {
        for (const text of ['', '1.4', '1.4.2.1', '01.4.2', '1.4.2-beta', 'vx.y.z', 'release-1']) {
            expect(parseVersion(text)).toBeNull();
        }
    });

    test('formats and tags round-trip', () => {
        expect(formatVersion(v('1.4.2'))).toBe('1.4.2');
        expect(tagFor(v('1.4.2'))).toBe('v1.4.2');
    });
});

describe('nextVersion', () => {
    const next = (released: (string | null | undefined)[], bump: Bump) =>
        formatVersion(nextVersion(released, bump));

    test('starts at 1.0.0', () => {
        expect(next([], 'patch')).toBe('1.0.0');
        expect(next([null, undefined, 'not-a-tag'], 'major')).toBe('1.0.0');
    });

    test('counts on from the highest release, update or APK', () => {
        const released = ['v1.0.0', 'v1.1.2', 'v1.0.3', undefined, 'v1.1.0'];
        expect(next(released, 'patch')).toBe('1.1.3');
        expect(next(released, 'minor')).toBe('1.2.0');
        expect(next(released, 'major')).toBe('2.0.0');
    });

    test('compares numbers, not strings', () => {
        expect(next(['v1.9.0', 'v1.10.0', 'v1.2.0'], 'minor')).toBe('1.11.0');
    });

    test('a picked version has to be above everything released', () => {
        const released = ['v1.13.1', 'v1.9.0', undefined];
        expect(isAboveAll(v('1.20.0'), released)).toBe(true);
        expect(isAboveAll(v('1.13.1'), released)).toBe(false);
        expect(isAboveAll(v('1.12.9'), released)).toBe(false);
        expect(next([...released, 'v1.20.0'], 'patch')).toBe('1.20.1');
    });

    test('counts on from an update that moved the major', () => {
        expect(next(['v1.4.0', 'v2.0.0'], 'patch')).toBe('2.0.1');
    });
});
