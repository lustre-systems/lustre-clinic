import { type FaqAudience, type FaqFilter, visibleTo } from './faq';

export type WhatsNewArt = 'selfFill' | 'expenses' | 'faq' | 'requirements';

export type WhatsNewSlide = {
    id: string;
    audience: FaqAudience;
    art: WhatsNewArt;
    title: string;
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
                    'Reminders › Requirements lists who still has to be told about a test, an X-ray or a form. WhatsApp opens with the message written.',
                    'A visit shows what is not done, on the day and at check-in. You can always check in anyway.',
                    'Tap Requirements on a patient’s record to add one or mark it done.',
                ],
                faqId: 'requirements',
            },
            {
                id: 'requirements-setup',
                audience: 'doctor',
                art: 'requirements',
                title: 'Set what each procedure needs',
                steps: [
                    'In Settings › Procedures & prices, open a procedure and add to Needed before it.',
                    'Patients get those as Pending when the procedure is planned or booked.',
                ],
                faqId: 'requirements-setup',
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
