export const color = {
    canvas: '#f4f4f6',
    surface: '#ffffff',
    surface2: '#f0f0f3',
    hair: '#f1f1f4',
    line: '#ececef',
    outline: 'rgba(17,17,20,0.14)',

    ink: '#111114',
    ink2: '#3a3a40',
    muted: '#8b8b92',
    inkFaint: '#b4b4bc',
    inverse: '#ffffff',

    inkDeep: '#0e1116',
    onDarkLine: 'rgba(255,255,255,0.12)',
    onDarkHair: 'rgba(255,255,255,0.09)',
    onDarkTrack: 'rgba(255,255,255,0.14)',
    onDarkMuted: 'rgba(255,255,255,0.4)',
    onDarkSoft: 'rgba(255,255,255,0.8)',
    successOnDark: '#8bf0b8',
    dueOnDark: '#ffb3b3',
    accentOnDark: '#a9bbff',
    successOnDarkSoft: 'rgba(139,240,184,0.12)',
    dueOnDarkSoft: 'rgba(255,179,179,0.12)',
    onDarkGuide: 'rgba(255,255,255,0.25)',

    accent: '#2f5bff',
    accentSoft: '#eaeeff',
    accentText: '#1d3bc7',

    success: '#12a150',
    successSoft: '#e8f6ee',
    successText: '#0d7a3d',
    successBright: '#16c964',

    due: '#ef5f28',
    dueSoft: '#fdeee7',
    dueText: '#b3411a',
    dueLight: '#f6a27f',

    older: '#0e8a5c',

    danger: '#e5342a',
    dangerSoft: '#fce4e4',
    dangerText: '#b21e15',

    live: '#7dff9b',
    wa: '#1f9d54',

    scrim: 'rgba(17,17,20,0.34)',
    transparent: 'transparent',
} as const;

// The tooth chart: porcelain teeth, seen from the biting side.
export const toothColor = {
    enamel: '#f4f6fa',
    enamelRim: '#ccd3e0',
    edge: '#aab4c6',
    shade: '#7c88a0',
    pit: '#64748f',
    groove: 'rgba(76,90,116,0.5)',
    pickedLight: '#6d8cff',
    pickedGroove: 'rgba(255,255,255,0.75)',
    number: '#5f5f67',
} as const;

export const space = {
    0: 0,
    0.5: 2,
    1: 4,
    1.5: 6,
    2: 8,
    2.5: 10,
    3: 12,
    3.5: 14,
    4: 16,
    4.5: 18,
    5: 20,
    6: 24,
    7: 28,
    8: 32,
    10: 40,
    12: 48,
} as const;

export const size = {
    gutter: 20,
    bleed: 16,
    row: 44,
    control: 48,
    button: 52,
    nav: 84,
    dock: 12,
    wide: 600,
    column: 640,
    broad: 980,
    sheet: 560,
} as const;

export const radius = {
    sm: 10,
    md: 12,
    lg: 14,
    xl: 16,
    xl2: 18,
    xl3: 24,
    xl4: 28,
    sheet: 26,
    full: 999,
} as const;

export const border = {
    hair: 1,
    thick: 1.5,
} as const;

export const font = {
    sans: {
        regular: 'InstrumentSans_400Regular',
        medium: 'InstrumentSans_500Medium',
        semibold: 'InstrumentSans_600SemiBold',
        bold: 'InstrumentSans_700Bold',
    },
    mono: {
        regular: 'DMMono_400Regular',
        medium: 'DMMono_500Medium',
        semibold: 'DMMono_500Medium',
        bold: 'DMMono_500Medium',
    },
    arabic: {
        regular: 'NotoNaskhArabic_400Regular',
        medium: 'NotoNaskhArabic_500Medium',
        semibold: 'NotoNaskhArabic_600SemiBold',
        bold: 'NotoNaskhArabic_700Bold',
    },
} as const;

export const type = {
    display: { fontSize: 34, lineHeight: 38, letterSpacing: -0.8 },
    title: { fontSize: 28, lineHeight: 32, letterSpacing: -0.6 },
    title2: { fontSize: 23, lineHeight: 28, letterSpacing: -0.4 },
    title3: { fontSize: 21, lineHeight: 26, letterSpacing: -0.3 },
    headline: { fontSize: 17, lineHeight: 22, letterSpacing: -0.2 },
    body: { fontSize: 15, lineHeight: 21, letterSpacing: 0 },
    callout: { fontSize: 14, lineHeight: 20, letterSpacing: 0 },
    subhead: { fontSize: 13, lineHeight: 18, letterSpacing: 0 },
    footnote: { fontSize: 12, lineHeight: 16, letterSpacing: 0 },
    caption: { fontSize: 11, lineHeight: 15, letterSpacing: 0 },
    hero: { fontSize: 68, lineHeight: 62, letterSpacing: -3.1 },
    figure: { fontSize: 30, lineHeight: 34, letterSpacing: 0 },
    figure2: { fontSize: 26, lineHeight: 30, letterSpacing: -0.65 },
    amount: { fontSize: 20, lineHeight: 24, letterSpacing: 0 },
    eyebrow: { fontSize: 10.5, lineHeight: 14, letterSpacing: 1.7 },
    tag: { fontSize: 9.5, lineHeight: 13, letterSpacing: 0.9 },
} as const;

export const shadow = {
    pill: '0 1px 2px rgba(17,17,20,0.06), 0 3px 8px rgba(17,17,20,0.05)',
    card: '0 4px 16px rgba(17,17,20,0.06)',
    dark: '0 6px 16px rgba(17,17,20,0.22)',
    hero: '0 16px 40px -10px rgba(0,0,0,0.45)',
    dock: '0 1px 2px rgba(17,17,20,0.05), 0 10px 28px -8px rgba(17,17,20,0.22)',
    fab: '0 8px 20px rgba(47,91,255,0.35)',
    float: '0 10px 28px -8px rgba(17,17,20,0.45)',
    detail: '0 1px 2px rgba(17,17,20,0.04), 0 12px 32px -16px rgba(17,17,20,0.16)',
    tileProfit: '0 8px 20px -8px #12a150',
    tileRevenue: '0 8px 20px -8px #111114',
    tileCost: '0 8px 20px -8px #ef5f28',
    tileNewPatients: '0 8px 20px -8px #2f5bff',
} as const;

function glow(rgb: string): string {
    const PEAK = 0.22;
    const half = [0, 0.1, 0.2, 0.3, 0.4, 0.5].map((at) => {
        const x = at / 0.5;
        const alpha = PEAK * (1 - (3 * x * x - 2 * x * x * x));
        return { at, alpha: Math.round(alpha * 1000) / 1000 };
    });
    const stops = [
        ...half,
        ...half
            .slice(0, -1)
            .reverse()
            .map(({ at, alpha }) => ({ at: 1 - at, alpha })),
    ];
    return `linear-gradient(135deg, ${stops.map(({ at, alpha }) => `rgba(${rgb},${alpha}) ${Math.round(at * 100)}%`).join(', ')})`;
}

export const gradient = {
    hero: 'linear-gradient(135deg, rgba(22,201,100,0.12) 0%, rgba(10,12,16,0) 45%, rgba(255,179,179,0.08) 100%)',
    float: 'linear-gradient(160deg, #41414b 0%, #1b1b20 55%, #0b0b0d 100%)',
    glowProfit: glow('139,240,184'),
    glowRevenue: glow('255,255,255'),
    glowCost: glow('255,179,179'),
    glowNewPatients: glow('169,187,255'),
} as const;

export type Color = keyof typeof color;
export type Space = keyof typeof space;
export type Radius = keyof typeof radius;
export type TypeVariant = keyof typeof type;
