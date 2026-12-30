import { expect, test } from 'bun:test';
import { type Advice, parseReply } from '../server/advice/claude.ts';
import { AdviceStore } from '../server/advice/store.ts';

const ADVICE: Advice = {
    summary: 'Do SDK 58 first.',
    items: [
        {
            branch: 'renovate/x',
            verdict: 'now',
            headline: 'Go to 58 before iOS.',
            reasons: ['iOS starts soon.'],
            checks: ['Open every sheet.'],
            effort: 'large',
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
