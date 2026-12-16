import { describe, expect, it } from 'bun:test';
import { COPY_AR } from '@lustre/shared';
import { FAQ, phoneFilter } from './faq';
import {
    AUDIENCE_TAG,
    compareVersions,
    latestRelease,
    planLaunch,
    shortVersion,
    slidesFor,
    WHATS_NEW,
    type WhatsNewRelease,
} from './whatsNew';

const RELEASES: WhatsNewRelease[] = [
    {
        version: '1.13.0',
        slides: [
            { id: 'a', audience: 'secretary', art: 'faq', title: 'A', steps: ['a'] },
            { id: 'b', audience: 'everyone', art: 'faq', title: 'B', steps: ['b'] },
        ],
    },
    {
        version: '1.14.0',
        slides: [{ id: 'c', audience: 'doctor', art: 'faq', title: 'C', steps: ['c'] }],
    },
];

describe('WHATS_NEW content', () => {
    it('links only to FAQ entries that exist', () => {
        const ids = new Set(FAQ.map((entry) => entry.id));
        const links = WHATS_NEW.flatMap((release) => release.slides)
            .map((slide) => slide.faqId)
            .filter((id): id is string => typeof id === 'string');
        expect(links.filter((id) => !ids.has(id))).toEqual([]);
    });

    it('has Arabic for every title, step and tag', () => {
        const copy = [
            ...Object.values(AUDIENCE_TAG),
            ...WHATS_NEW.flatMap((release) =>
                release.slides.flatMap((slide) => [slide.title, ...slide.steps]),
            ),
        ];
        expect(copy.filter((value) => !(value in COPY_AR))).toEqual([]);
    });

    it('gives every slide a unique id and every release a unique version', () => {
        const slides = WHATS_NEW.flatMap((release) => release.slides.map((slide) => slide.id));
        expect(new Set(slides).size).toBe(slides.length);
        expect(new Set(WHATS_NEW.map((release) => release.version)).size).toBe(WHATS_NEW.length);
    });
});

describe('versions', () => {
    it('compares numerically, part by part', () => {
        expect(compareVersions('1.13.0', '1.9.9')).toBe(1);
        expect(compareVersions('1.13.0', '1.13')).toBe(0);
        expect(compareVersions('1.12.4', '1.13.0')).toBe(-1);
    });

    it('shortens to major.minor', () => {
        expect(shortVersion('1.13.2')).toBe('1.13');
    });
});

describe('planLaunch', () => {
    it('shows nothing on a fresh install and marks the current version seen', () => {
        expect(planLaunch({ current: '1.14.0', seen: null, upgraded: false, releases: RELEASES })).toEqual({
            versions: [],
            seen: '1.14.0',
        });
    });

    it('shows every released version to a phone that never saw one', () => {
        expect(planLaunch({ current: '1.14.0', seen: null, upgraded: true, releases: RELEASES })).toEqual({
            versions: ['1.13.0', '1.14.0'],
            seen: '1.14.0',
        });
    });

    it('shows only releases newer than the last one seen', () => {
        const plan = planLaunch({ current: '1.14.1', seen: '1.13.0', upgraded: true, releases: RELEASES });
        expect(plan).toEqual({ versions: ['1.14.0'], seen: '1.14.1' });
    });

    it('shows nothing again once seen', () => {
        const plan = planLaunch({ current: '1.14.0', seen: '1.14.0', upgraded: true, releases: RELEASES });
        expect(plan.versions).toEqual([]);
    });

    it('never shows a release newer than the installed app', () => {
        const plan = planLaunch({ current: '1.13.5', seen: '1.12.0', upgraded: true, releases: RELEASES });
        expect(plan).toEqual({ versions: ['1.13.0'], seen: '1.13.5' });
    });

    it('treats an unreleased dev build as having every release', () => {
        const plan = planLaunch({ current: '0.0.0', seen: null, upgraded: true, releases: RELEASES });
        expect(plan).toEqual({ versions: ['1.13.0', '1.14.0'], seen: '1.14.0' });
    });
});

describe('slidesFor', () => {
    const ids = (filter: Parameters<typeof slidesFor>[1]) =>
        slidesFor(['1.13.0', '1.14.0'], filter, RELEASES).map((slide) => slide.id);

    it('filters by the phone’s role, oldest release first', () => {
        expect(ids('secretary')).toEqual(['a', 'b']);
        expect(ids('doctor')).toEqual(['b', 'c']);
        expect(ids('all')).toEqual(['a', 'b', 'c']);
    });

    it('carries the release version on each slide', () => {
        expect(slidesFor(['1.14.0'], 'all', RELEASES)).toEqual([
            { ...RELEASES[1]?.slides[0], version: '1.14.0' } as never,
        ]);
    });

    it('shows admin and local phones everything', () => {
        expect(phoneFilter('secretary', true)).toBe('all');
        expect(phoneFilter('doctor', false)).toBe('doctor');
    });
});

describe('latestRelease', () => {
    it('is the newest release the installed app has', () => {
        expect(latestRelease('1.13.2', RELEASES)?.version).toBe('1.13.0');
        expect(latestRelease('1.12.0', RELEASES)).toBeNull();
        expect(latestRelease('0.0.0', RELEASES)?.version).toBe('1.14.0');
    });
});
