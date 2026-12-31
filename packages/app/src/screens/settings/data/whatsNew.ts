import { type FaqAudience, type FaqFilter, visibleTo } from './faq';

const DEMO_ARTS = ['requirements', 'needed', 'tooth', 'day', 'foldable'] as const;

/** Art that plays the feature, one step at a time. */
export type DemoArt = (typeof DEMO_ARTS)[number];

export type WhatsNewArt = DemoArt | 'selfFill' | 'expenses' | 'faq';

export function isDemo(art: WhatsNewArt): art is DemoArt {
    return DEMO_ARTS.some((demo) => demo === art);
}

export const STEP_MS = 4300;
const READING_MS = 3500;

/** How long a slide stays up in the recorded video. */
export function playTime({ art, steps }: Pick<WhatsNewSlide, 'art' | 'steps'>): number {
    return isDemo(art) ? steps.length * STEP_MS : READING_MS;
}

export type WhatsNewSlide = {
    id: string;
    audience: FaqAudience;
    art: WhatsNewArt;
    title: string;
    /** Where the art is a demo, one line for each of its steps. */
    steps: readonly string[];
    faqId?: string | null;
};

export type WhatsNewRelease = {
    version: string;
    slides: readonly WhatsNewSlide[];
};

export type ShownSlide = WhatsNewSlide & { version: string };

export const WHATS_NEW: readonly WhatsNewRelease[] = [
    {
        version: '1.14.0',
        slides: [
            {
                id: 'requirements',
                audience: 'everyone',
                art: 'requirements',
                title: 'What a patient needs before a procedure',
                steps: [
                    'In Reminders › Requirements, tap WhatsApp.',
                    'The message is ready. Send it.',
                    'When it is back, tap Mark done.',
                ],
                faqId: 'requirements',
            },
            {
                id: 'requirements-setup',
                audience: 'doctor',
                art: 'needed',
                title: 'Set what each procedure needs',
                steps: [
                    'In Settings › Procedures & prices, open a procedure.',
                    'Tap Add a requirement.',
                    'Pick what every patient needs first.',
                ],
                faqId: 'requirements-setup',
            },
            {
                id: 'tooth-chart',
                audience: 'everyone',
                art: 'tooth',
                title: 'Pick a tooth on a drawing of the mouth',
                steps: [
                    'Adding a procedure? Tap the tooth.',
                    'Baby teeth? Switch at the top.',
                    'Then tap it the same way.',
                ],
            },
            {
                id: 'day-touches',
                audience: 'everyone',
                art: 'day',
                title: 'The day, clearer at a glance',
                steps: [
                    'The next patient’s card says what they are in for.',
                    'A check and a soft sound confirm a finished action.',
                ],
            },
            {
                id: 'foldables',
                audience: 'doctor',
                art: 'foldable',
                title: 'Unfold your phone, see more',
                steps: [
                    'Unfold it, and the app uses the whole screen. Tablets too.',
                    'What you tap opens beside the list.',
                    'Stats uses all of it too.',
                ],
            },
        ],
    },
    {
        version: '1.13.0',
        slides: [
            {
                id: 'self-fill',
                audience: 'secretary',
                art: 'selfFill',
                title: 'Patients can fill in their own details',
                steps: [
                    'On New patient, tap Let the patient fill this in.',
                    'Hand them the phone. They answer one question at a time.',
                    'Press and hold to take it back, check the answers, then Save.',
                ],
                faqId: 'self-fill',
            },
            {
                id: 'stats-expenses',
                audience: 'doctor',
                art: 'expenses',
                title: 'Expenses and branches in Stats',
                steps: [
                    'On Stats, tap Add expense on the Cost card to enter the lab bill, rent or any monthly cost.',
                    'Expenses come off the profit in This month, This year and All time.',
                    'The Branches card shows each branch’s profit, with a bar for every point. Tap a bar to see it.',
                ],
                faqId: 'expenses',
            },
            {
                id: 'faq',
                audience: 'everyone',
                art: 'faq',
                title: 'Answers to everyday questions',
                steps: [
                    'Settings › Help › FAQ has short answers about booking, payments, lab work and reminders. Search works in English and Arabic.',
                ],
                faqId: null,
            },
        ],
    },
];

export const AUDIENCE_TAG: Record<FaqAudience, string> = {
    doctor: 'FOR THE DOCTOR',
    secretary: 'FOR THE DESK',
    everyone: 'FOR EVERYONE',
};

const UNRELEASED = '0.0.0';

function parts(version: string): number[] {
    return version.split('.').map((part) => Number.parseInt(part, 10) || 0);
}

export function compareVersions(a: string, b: string): number {
    const left = parts(a);
    const right = parts(b);
    for (let i = 0; i < Math.max(left.length, right.length); i++) {
        const diff = (left[i] ?? 0) - (right[i] ?? 0);
        if (diff !== 0) return Math.sign(diff);
    }
    return 0;
}

export function shortVersion(version: string): string {
    const [major = 0, minor = 0] = parts(version);
    return `${major}.${minor}`;
}

export function released(
    current: string,
    releases: readonly WhatsNewRelease[] = WHATS_NEW,
): WhatsNewRelease[] {
    if (current === UNRELEASED) return [...releases];
    return releases.filter((release) => compareVersions(release.version, current) <= 0);
}

export type LaunchPlan = {
    versions: string[];
    seen: string;
};

export function planLaunch({
    current,
    seen,
    upgraded,
    releases = WHATS_NEW,
}: {
    current: string;
    seen: string | null;
    upgraded: boolean;
    releases?: readonly WhatsNewRelease[];
}): LaunchPlan {
    const out = released(current, releases);
    const newest = out.reduce(
        (top, release) => (compareVersions(release.version, top) > 0 ? release.version : top),
        current,
    );
    if (seen === null && !upgraded) return { versions: [], seen: newest };
    const versions = out
        .filter((release) => seen === null || compareVersions(release.version, seen) > 0)
        .map((release) => release.version);
    return { versions, seen: newest };
}

export function slidesFor(
    versions: readonly string[],
    filter: FaqFilter,
    releases: readonly WhatsNewRelease[] = WHATS_NEW,
): ShownSlide[] {
    return releases
        .filter((release) => versions.includes(release.version))
        .sort((a, b) => compareVersions(a.version, b.version))
        .flatMap((release) =>
            release.slides
                .filter((slide) => visibleTo(filter, slide))
                .map((slide) => ({ ...slide, version: release.version })),
        );
}

export function latestRelease(
    current: string,
    releases: readonly WhatsNewRelease[] = WHATS_NEW,
): WhatsNewRelease | null {
    return released(current, releases).sort((a, b) => compareVersions(b.version, a.version))[0] ?? null;
}
