import { useSyncExternalStore } from 'react';
import {
    Dimensions,
    PixelRatio,
    Text as RNText,
    type TextProps as RNTextProps,
    StyleSheet,
} from 'react-native';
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

function subscribe(changed: () => void): () => void {
    const subscription = Dimensions.addEventListener('change', changed);
    return () => subscription.remove();
}

const NUDGE = 0.0001;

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

    // Android remembers how wide a string was and does not ask again when a fold
    // moves it to a screen of another density, where it may need a pixel more and
    // lose its end. Spacing too small to see makes it a string not yet measured.
    const nudge = useSyncExternalStore(subscribe, PixelRatio.get) * NUDGE;

    return (
        <RNText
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
