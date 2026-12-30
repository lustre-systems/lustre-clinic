import { expect, test } from 'bun:test';
import { type Advice, parseReply } from '../server/advice/claude.ts';
import { adviceFor, coversEachOnce } from '../server/advice/match.ts';
import { AdviceStore } from '../server/advice/store.ts';
import { versionChange, versionKey } from '../server/dependencies/versions.ts';

const CHANGE = versionChange('expo', '57.0.0', '58.1.0');

const ADVICE: Advice = {
    items: [
        {
            branch: 'renovate/x',
            verdict: 'breaks',
            line: 'Every sheet needs retesting.',
            details: ['Gesture handler moves to 3.'],
            needsApk: true,
            sources: ['https://expo.dev/changelog/sdk-58'],
        },
    ],
};

test('parseReply takes the structured answer, or the same JSON as text', () => {
    const structured = JSON.stringify({ is_error: false, structured_output: ADVICE });
    const text = JSON.stringify({ is_error: false, result: JSON.stringify(ADVICE) });
    expect(parseReply(structured)).toEqual(ADVICE);
    expect(parseReply(text)).toEqual(ADVICE);
});

test('parseReply reports a refused or failed run', () => {
    const failed = JSON.stringify({ is_error: true, result: 'usage limit reached' });
    expect(() => parseReply(failed)).toThrow('usage limit reached');
});

test('the store keeps only the newest advice', () => {
    const store = new AdviceStore(':memory:');
    expect(store.read()).toBeNull();
    store.save({ ...ADVICE, at: 1, plans: 'a', versions: {} });
    store.save({ ...ADVICE, at: 2, plans: 'b', versions: { 'renovate/x': 'expo@58.1.0' } });
    expect(store.read()?.at).toBe(2);
});

test('advice holds only for the versions it was written for', () => {
    const advice = { items: ADVICE.items, versions: { 'renovate/x': versionKey([CHANGE]) } };
    const newTarget = versionChange('expo', '57.0.0', '58.2.0');
    const newSource = versionChange('expo', '58.0.0', '58.1.0');
    const branch = 'renovate/x';

    expect(adviceFor({ branch, changes: [CHANGE] }, advice)?.verdict).toBe('breaks');
    expect(adviceFor({ branch, changes: [newTarget] }, advice)).toBeNull();
    expect(adviceFor({ branch, changes: [newSource] }, advice)).toBeNull();
});

test('an update with no known versions never matches advice', () => {
    const advice = { items: ADVICE.items, versions: { 'renovate/x': versionKey([]) } };
    expect(adviceFor({ branch: 'renovate/x', changes: [] }, advice)).toBeNull();
});

test('a reply has to cover every update exactly once', () => {
    const [item] = ADVICE.items;
    if (!item) throw new Error('no item');
    expect(coversEachOnce([item], ['renovate/x'])).toBe(true);
    expect(coversEachOnce([], ['renovate/x'])).toBe(false);
    expect(coversEachOnce([item, item], ['renovate/x'])).toBe(false);
    expect(coversEachOnce([item, item], ['renovate/x', 'renovate/y'])).toBe(false);
});
