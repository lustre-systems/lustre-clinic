import type { Locale } from '@lustre/shared';
import type { DemoArt } from '../../data/whatsNew';

/** In the pixels of the capture. */
export type Box = { x: number; y: number; width: number; height: number };

export type Shot = {
    image: number;
    /** What the step is about. On the last capture, only where to look. */
    target: Box;
    /** The step taps the target, which leads to the next capture. */
    taps: boolean;
    /** How far down to look, when the middle of the target is not it. */
    look?: number;
};

export type FoldShots = {
    folded: number;
    list: number;
    patient: number;
    stats: number;
    /** The patient tapped on `list`. */
    target: Box;
};

/** Boxes are measured on a 1080px wide phone, below its status bar. */
export const SHOT_WIDTH = 1080;
export const SHOT_RATIO = 2260 / 1080;
export const OPEN_WIDTH = 2160;

// The set switch and the picked tooth, both in view.
const WHOLE_JAW = 700;

// Captured from the app's demo clinic, in each language.
export const SCREEN_SHOTS: Record<Exclude<DemoArt, 'foldable'>, Record<Locale, readonly Shot[]>> = {
    requirements: {
        en: [
            {
                image: require('../../../../../assets/whats-new/1.14/en/req1.webp'),
                target: { x: 678, y: 465, width: 318, height: 115 },
                taps: true,
            },
            {
                image: require('../../../../../assets/whats-new/1.14/en/req2.webp'),
                target: { x: 53, y: 1861, width: 975, height: 137 },
                taps: true,
            },
            {
                image: require('../../../../../assets/whats-new/1.14/en/req3.webp'),
                target: { x: 672, y: 1313, width: 324, height: 115 },
                taps: true,
            },
            {
                image: require('../../../../../assets/whats-new/1.14/en/req4.webp'),
                target: { x: 53, y: 310, width: 975, height: 115 },
                taps: false,
            },
        ],
        ar: [
            {
                image: require('../../../../../assets/whats-new/1.14/ar/req1.webp'),
                target: { x: 84, y: 465, width: 237, height: 115 },
                taps: true,
            },
            {
                image: require('../../../../../assets/whats-new/1.14/ar/req2.webp'),
                target: { x: 53, y: 1840, width: 975, height: 137 },
                taps: true,
            },
            {
                image: require('../../../../../assets/whats-new/1.14/ar/req3.webp'),
                target: { x: 84, y: 1269, width: 298, height: 116 },
                taps: true,
            },
            {
                image: require('../../../../../assets/whats-new/1.14/ar/req4.webp'),
                target: { x: 53, y: 310, width: 975, height: 115 },
                taps: false,
            },
        ],
    },
    needed: {
        en: [
            {
                image: require('../../../../../assets/whats-new/1.14/en/set1.webp'),
                target: { x: 56, y: 1458, width: 970, height: 160 },
                taps: true,
            },
            {
                image: require('../../../../../assets/whats-new/1.14/en/set2.webp'),
                target: { x: 56, y: 1195, width: 970, height: 116 },
                taps: true,
            },
            {
                image: require('../../../../../assets/whats-new/1.14/en/set3.webp'),
                target: { x: 56, y: 903, width: 970, height: 126 },
                taps: true,
            },
            {
                image: require('../../../../../assets/whats-new/1.14/en/set4.webp'),
                target: { x: 56, y: 903, width: 970, height: 126 },
                taps: false,
            },
        ],
        ar: [
            {
                image: require('../../../../../assets/whats-new/1.14/ar/set1.webp'),
                target: { x: 56, y: 1458, width: 970, height: 160 },
                taps: true,
            },
            {
                image: require('../../../../../assets/whats-new/1.14/ar/set2.webp'),
                target: { x: 56, y: 1121, width: 970, height: 116 },
                taps: true,
            },
            {
                image: require('../../../../../assets/whats-new/1.14/ar/set3.webp'),
                target: { x: 56, y: 882, width: 970, height: 126 },
                taps: true,
            },
            {
                image: require('../../../../../assets/whats-new/1.14/ar/set4.webp'),
                target: { x: 56, y: 882, width: 970, height: 126 },
                taps: false,
            },
        ],
    },
    tooth: {
        en: [
            {
                image: require('../../../../../assets/whats-new/1.14/en/tooth1.webp'),
                target: { x: 838, y: 859, width: 84, height: 84 },
                taps: true,
                look: WHOLE_JAW,
            },
            {
                image: require('../../../../../assets/whats-new/1.14/en/tooth2.webp'),
                target: { x: 818, y: 391, width: 199, height: 100 },
                taps: true,
                look: WHOLE_JAW,
            },
            {
                image: require('../../../../../assets/whats-new/1.14/en/tooth3.webp'),
                target: { x: 781, y: 855, width: 84, height: 84 },
                taps: true,
                look: WHOLE_JAW,
            },
            {
                image: require('../../../../../assets/whats-new/1.14/en/tooth4.webp'),
                target: { x: 781, y: 855, width: 84, height: 84 },
                taps: false,
                look: WHOLE_JAW,
            },
        ],
        ar: [
            {
                image: require('../../../../../assets/whats-new/1.14/ar/tooth1.webp'),
                target: { x: 827, y: 863, width: 84, height: 84 },
                taps: true,
                look: WHOLE_JAW,
            },
            {
                image: require('../../../../../assets/whats-new/1.14/ar/tooth2.webp'),
                target: { x: 64, y: 412, width: 200, height: 100 },
                taps: true,
                look: WHOLE_JAW,
            },
            {
                image: require('../../../../../assets/whats-new/1.14/ar/tooth3.webp'),
                target: { x: 771, y: 860, width: 84, height: 84 },
                taps: true,
                look: WHOLE_JAW,
            },
            {
                image: require('../../../../../assets/whats-new/1.14/ar/tooth4.webp'),
                target: { x: 771, y: 860, width: 84, height: 84 },
                taps: false,
                look: WHOLE_JAW,
            },
        ],
    },
    day: {
        en: [
            {
                image: require('../../../../../assets/whats-new/1.14/en/day1.webp'),
                target: { x: 80, y: 500, width: 900, height: 85 },
                taps: false,
            },
            {
                image: require('../../../../../assets/whats-new/1.14/en/day2.webp'),
                target: { x: 53, y: 1803, width: 975, height: 136 },
                taps: true,
            },
            {
                image: require('../../../../../assets/whats-new/1.14/en/day3.webp'),
                target: { x: 53, y: 1560, width: 975, height: 200 },
                taps: false,
            },
        ],
        ar: [
            {
                image: require('../../../../../assets/whats-new/1.14/ar/day1.webp'),
                target: { x: 80, y: 500, width: 900, height: 85 },
                taps: false,
            },
            {
                image: require('../../../../../assets/whats-new/1.14/ar/day2.webp'),
                target: { x: 53, y: 1803, width: 975, height: 136 },
                taps: true,
            },
            {
                image: require('../../../../../assets/whats-new/1.14/ar/day3.webp'),
                target: { x: 53, y: 1560, width: 975, height: 200 },
                taps: false,
            },
        ],
    },
};

export const FOLD_SHOTS: Record<Locale, FoldShots> = {
    en: {
        folded: require('../../../../../assets/whats-new/1.14/en/foldA.webp'),
        list: require('../../../../../assets/whats-new/1.14/en/foldB.webp'),
        patient: require('../../../../../assets/whats-new/1.14/en/foldC.webp'),
        stats: require('../../../../../assets/whats-new/1.14/en/foldD.webp'),
        target: { x: 53, y: 1864, width: 973, height: 177 },
    },
    ar: {
        folded: require('../../../../../assets/whats-new/1.14/ar/foldA.webp'),
        list: require('../../../../../assets/whats-new/1.14/ar/foldB.webp'),
        patient: require('../../../../../assets/whats-new/1.14/ar/foldC.webp'),
        stats: require('../../../../../assets/whats-new/1.14/ar/foldD.webp'),
        target: { x: 1134, y: 1864, width: 973, height: 177 },
    },
};
