import { useSyncExternalStore } from 'react';
import {
    Dimensions,
    type LayoutChangeEvent,
    Text as RNText,
    type TextProps as RNTextProps,
    StyleSheet,
} from 'react-native';
import { createScreenChanges } from './screenChanges';
import { color, font, type } from './tokens';

export type TextVariant = keyof typeof type;

export type TextWeight = keyof typeof font.sans;

export type TextTone =
    | 'ink'
    | 'ink2'
    | 'muted'
    | 'accent'
    | 'success'
    | 'due'
    | 'danger'
    | 'wa'
    | 'inverse'
    | 'live'
    | 'older'
    | 'dueText'
    | 'successText'
    | 'successOnDark'
    | 'dueLight'
    | 'dueOnDark'
    | 'accentText'
    | 'accentOnDark';

type Script = keyof typeof font;

const MONO_VARIANTS: ReadonlySet<TextVariant> = new Set<TextVariant>([
    'figure',
    'figure2',
    'amount',
    'eyebrow',
    'tag',
]);

const UPPERCASE_VARIANTS: ReadonlySet<TextVariant> = new Set<TextVariant>(['eyebrow', 'tag']);

const DEFAULT_WEIGHT: Record<TextVariant, TextWeight> = {
    display: 'bold',
    title: 'bold',
    title2: 'bold',
    title3: 'semibold',
    headline: 'semibold',
    body: 'regular',
    callout: 'regular',
    subhead: 'regular',
    footnote: 'regular',
    caption: 'regular',
    hero: 'bold',
    figure: 'medium',
    figure2: 'medium',
    amount: 'medium',
    eyebrow: 'medium',
    tag: 'medium',
};

const TONE: Record<TextTone, string> = {
    ink: color.ink,
    ink2: color.ink2,
    muted: color.muted,
    accent: color.accent,
    success: color.success,
    due: color.due,
    danger: color.danger,
    wa: color.wa,
    inverse: color.inverse,
    live: color.live,
    older: color.older,
    dueText: color.dueText,
    successText: color.successText,
    successOnDark: color.successOnDark,
    dueLight: color.dueLight,
    dueOnDark: color.dueOnDark,
    accentText: color.accentText,
    accentOnDark: color.accentOnDark,
};

const styles = StyleSheet.create({
    uppercase: { textTransform: 'uppercase' },
    metrics: { includeFontPadding: false },
});

const ARABIC = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/;

export function containsArabic(node: React.ReactNode): boolean {
    if (typeof node === 'string') return ARABIC.test(node);
    if (Array.isArray(node)) return node.some(containsArabic);
    return false;
}

const screen = createScreenChanges(Dimensions.get('window'));
Dimensions.addEventListener('change', ({ window }) => screen.windowChanged(window));

/** For the root view only: tells `Text` when a fold has reached the native layout. */
export function noteRootLayout(event: LayoutChangeEvent) {
    screen.rootLaidOut(event.nativeEvent.layout.width);
}

/** Runs each time a fold has reached both JS and the native layout. Returns the way to stop. */
export const onScreenSettled = screen.subscribe;

// After a fold Android can keep the width a string had on the other screen, and
// lose its last word. So each change of screen draws it as a new view (`key`),
// with a spacing never used before, too small to see, so it is measured again.
const NUDGE = 0.00001;

export type TextProps = RNTextProps & {
    variant?: TextVariant;
    weight?: TextWeight;
    tone?: TextTone;
    script?: Script;
};

export function Text({
    variant = 'body',
    weight,
    tone = 'ink',
    script,
    style,
    children,
    allowFontScaling = false,
    ...rest
}: TextProps) {
    const resolvedScript: Script =
        script ?? (MONO_VARIANTS.has(variant) ? 'mono' : containsArabic(children) ? 'arabic' : 'sans');

    const screens = useSyncExternalStore(screen.subscribe, screen.count);
    const nudge = screens * NUDGE;

    return (
        <RNText
            key={screens}
            allowFontScaling={allowFontScaling}
            style={[
                type[variant],
                styles.metrics,
                { letterSpacing: (resolvedScript === 'arabic' ? 0 : type[variant].letterSpacing) + nudge },
                { fontFamily: font[resolvedScript][weight ?? DEFAULT_WEIGHT[variant]], color: TONE[tone] },
                UPPERCASE_VARIANTS.has(variant) && styles.uppercase,
                style,
            ]}
            {...rest}
        >
            {children}
        </RNText>
    );
}
