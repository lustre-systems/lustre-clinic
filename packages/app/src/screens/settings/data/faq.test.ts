import { describe, expect, it } from 'bun:test';
import { COPY_AR, localizeCopy } from '@lustre/shared';
import { FAQ, FAQ_TOPICS, type FaqEntry, normalize, searchFaq, visibleTo } from './faq';

const english = (copy: string) => copy;
const arabic = (copy: string) => localizeCopy('ar', copy);
const ids = (entries: FaqEntry[]) => entries.map((entry) => entry.id);

describe('FAQ content', () => {
    it('has an Arabic entry for every question, answer and topic', () => {
        const copy = [
            ...FAQ_TOPICS.map((topic) => topic.title),
            ...FAQ.flatMap((entry) => [entry.question, entry.answer]),
        ];
        expect(copy.filter((value) => !(value in COPY_AR))).toEqual([]);
    });

    it('gives every entry a unique id and a listed topic', () => {
        expect(new Set(ids([...FAQ])).size).toBe(FAQ.length);
        const topics = new Set(FAQ_TOPICS.map((topic) => topic.topic));
        expect(FAQ.filter((entry) => !topics.has(entry.topic))).toEqual([]);
    });

    it('has something under every topic for both roles', () => {
        for (const { topic } of FAQ_TOPICS) {
            const inTopic = FAQ.filter((entry) => entry.topic === topic);
            expect(inTopic.length).toBeGreaterThan(0);
        }
        expect(FAQ.some((entry) => visibleTo('doctor', entry))).toBe(true);
        expect(FAQ.some((entry) => visibleTo('secretary', entry))).toBe(true);
    });
});

describe('visibleTo', () => {
    const doctorOnly = FAQ.find((entry) => entry.audience === 'doctor') as FaqEntry;
    const everyone = FAQ.find((entry) => entry.audience === 'everyone') as FaqEntry;

    it('shows everything under All', () => {
        expect(FAQ.every((entry) => visibleTo('all', entry))).toBe(true);
    });

    it('hides the other role’s questions but keeps shared ones', () => {
        expect(visibleTo('secretary', doctorOnly)).toBe(false);
        expect(visibleTo('doctor', doctorOnly)).toBe(true);
        expect(visibleTo('secretary', everyone)).toBe(true);
    });
});

describe('normalize', () => {
    it('folds case, punctuation and Arabic letter variants', () => {
        expect(normalize('  Walk-in?  ')).toBe('walk in');
        expect(normalize('إلغاء')).toBe(normalize('الغاء'));
        expect(normalize('مُسْتَحَق')).toBe('مستحق');
        expect(normalize('الشكوى')).toBe('الشكوي');
        expect(normalize('رسالة')).toBe('رساله');
    });
});

describe('searchFaq', () => {
    it('returns nothing for an empty query', () => {
        expect(searchFaq(FAQ, '   ', english)).toEqual([]);
    });

    it('finds by words in the question or answer', () => {
        expect(ids(searchFaq(FAQ, 'walk-in', english))).toContain('walk-in');
        expect(ids(searchFaq(FAQ, 'paper book', english))[0]).toBe('old-visit');
    });

    it('needs every word to match', () => {
        expect(ids(searchFaq(FAQ, 'cancel appointment', english))).toContain('move-cancel');
        expect(searchFaq(FAQ, 'cancel zebra', english)).toEqual([]);
    });

    it('finds by keywords that are never shown', () => {
        expect(ids(searchFaq(FAQ, 'undo', english))).toContain('last-done');
        expect(ids(searchFaq(FAQ, 'instapay', english))).toContain('record-payment');
    });

    it('ranks question matches above answer matches', () => {
        const inQuestion = searchFaq(FAQ, 'reminder', english).map((entry) =>
            entry.question.toLowerCase().includes('reminder'),
        );
        expect(inQuestion).toContain(false);
        expect(inQuestion).toEqual([...inQuestion].sort((a, b) => Number(b) - Number(a)));
    });

    it('finds Arabic text with or without hamza and diacritics', () => {
        expect(ids(searchFaq(FAQ, 'الغاء', arabic))).toContain('move-cancel');
        expect(ids(searchFaq(FAQ, 'بانتظار المعمل', arabic))).toContain('lab');
    });

    it('still matches English words while the app is in Arabic', () => {
        expect(ids(searchFaq(FAQ, 'walk-in', arabic))).toContain('walk-in');
    });
});
