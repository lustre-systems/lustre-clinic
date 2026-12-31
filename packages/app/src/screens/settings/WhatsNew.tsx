import type { CopyKey } from '@lustre/shared';
import { type ComponentType, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { GLYPH, type IconProps, icon } from '../../components/domain';
import { Button, Chevron, Sheet, useHardwareBack } from '../../components/ui';
import { useT } from '../../i18n';
import { color, radius, shadow, space, Text } from '../../theme';
import { Pill } from './components/Pill';
import { DemoSlide } from './components/whatsNew/DemoSlide';
import { useAutoplay } from './components/whatsNew/useAutoplay';
import {
    AUDIENCE_TAG,
    isDemo,
    playTime,
    type ShownSlide,
    shortVersion,
    type WhatsNewArt,
} from './data/whatsNew';
import { FaqScreen } from './FaqScreen';

export type WhatsNewProps = {
    slides: readonly ShownSlide[];
    visible: boolean;
    onDone: () => void;
    /** Turns its own pages, for the recorded video. */
    autoplay?: boolean;
};

type FaqTarget = { id: string | null };

export function WhatsNew({ slides, visible, onDone, autoplay = false }: WhatsNewProps) {
    const [index, setIndex] = useState(0);
    const [faq, setFaq] = useState<FaqTarget | null>(null);
    const [wasVisible, setWasVisible] = useState(visible);

    if (visible !== wasVisible) {
        setWasVisible(visible);
        if (visible) {
            setIndex(0);
            setFaq(null);
        }
    }

    useHardwareBack(visible && faq !== null, () => {
        setFaq(null);
        return true;
    });

    const slide = slides[Math.min(index, slides.length - 1)];

    function next() {
        if (index + 1 < slides.length) setIndex(index + 1);
        else onDone();
    }

    const playMs = autoplay && visible && slide ? playTime(slide) : null;
    useAutoplay(slide?.id, playMs, next);

    if (!slide) return null;

    return (
        <>
            <Sheet visible={visible && faq === null} onClose={onDone} testID="whats-new">
                <SlideView
                    slide={slide}
                    index={index}
                    count={slides.length}
                    onClose={onDone}
                    onBack={() => setIndex(index - 1)}
                    onNext={next}
                    onFaq={() => setFaq({ id: slide.faqId ?? null })}
                />
            </Sheet>

            {visible && faq ? (
                <View style={styles.overlay}>
                    <FaqScreen focus={faq.id} backLabel="What's new" onBack={() => setFaq(null)} />
                </View>
            ) : null}
        </>
    );
}

function SlideView({
    slide,
    index,
    count,
    onClose,
    onBack,
    onNext,
    onFaq,
}: {
    slide: ShownSlide;
    index: number;
    count: number;
    onClose: () => void;
    onBack: () => void;
    onNext: () => void;
    onFaq: () => void;
}) {
    const t = useT();
    const last = index === count - 1;
    const { art } = slide;

    return (
        <View style={styles.slide}>
            <View style={styles.top}>
                <Text variant="eyebrow" weight="semibold" tone="muted">
                    {t('New in Lustre {version}', { version: shortVersion(slide.version) })}
                </Text>
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('Close')}
                    onPress={onClose}
                    hitSlop={space[2]}
                    style={({ pressed }) => [styles.close, pressed && styles.pressed]}
                    testID="whats-new-close"
                >
                    <GLYPH.close size={20} color={color.ink2} strokeWidth={2} />
                </Pressable>
            </View>

            {isDemo(art) ? <DemoSlide key={slide.id} slide={slide} art={art} /> : <TextSlide slide={slide} />}

            {slide.faqId !== undefined ? (
                <Pressable
                    accessibilityRole="button"
                    onPress={onFaq}
                    style={({ pressed }) => [styles.faq, pressed && styles.pressed]}
                    testID="whats-new-faq"
                >
                    <View style={styles.faqLabel}>
                        <GLYPH.help size={18} color={color.accentText} strokeWidth={1.8} />
                        <Text variant="body" weight="semibold" tone="accentText">
                            {t(slide.faqId === null ? 'Open the FAQ' : 'Read more in the FAQ')}
                        </Text>
                    </View>
                    <Chevron direction="forward" tone="accent" />
                </Pressable>
            ) : null}

            <View style={styles.footer}>
                {index > 0 ? (
                    <Button
                        label="Back"
                        variant="ghost"
                        onPress={onBack}
                        style={styles.back}
                        testID="whats-new-back"
                    />
                ) : null}
                {count > 1 ? <Dots index={index} count={count} /> : <View />}
                <Button
                    label={last ? 'Got it' : 'Next'}
                    variant={last ? 'primary' : 'accent'}
                    onPress={onNext}
                    style={styles.next}
                    testID={last ? 'whats-new-done' : 'whats-new-next'}
                />
            </View>
        </View>
    );
}

function TextSlide({ slide }: { slide: ShownSlide }) {
    const t = useT();
    const [single] = slide.steps.length === 1 ? slide.steps : [];

    return (
        <>
            <Art art={slide.art} />

            <View style={styles.heading}>
                <Pill tone={slide.audience === 'everyone' ? 'muted' : 'soft'}>
                    {AUDIENCE_TAG[slide.audience]}
                </Pill>
                <Text variant="title2" weight="semibold" accessibilityRole="header">
                    {t(slide.title)}
                </Text>
            </View>

            {single !== undefined ? (
                <Text variant="body" tone="ink2">
                    {t(single)}
                </Text>
            ) : (
                <View style={styles.steps}>
                    {slide.steps.map((step, n) => (
                        <View key={step} style={styles.step}>
                            <View style={styles.number}>
                                <Text variant="footnote" weight="semibold" tone="inverse">
                                    {n + 1}
                                </Text>
                            </View>
                            <Text variant="body" tone="ink2" style={styles.stepText}>
                                {t(step)}
                            </Text>
                        </View>
                    ))}
                </View>
            )}
        </>
    );
}

function Dots({ index, count }: { index: number; count: number }) {
    const t = useT();
    return (
        <View
            style={styles.dots}
            accessible
            accessibilityLabel={t('Slide {index} of {count}', { index: index + 1, count })}
        >
            {Array.from({ length: count }, (_, n) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: dots are positions, nothing else identifies them
                <View key={n} style={[styles.dot, n === index && styles.dotOn]} />
            ))}
        </View>
    );
}

type CardArtProps = { label: CopyKey; Icon: ComponentType<IconProps> };

const CARD_ART: Partial<Record<WhatsNewArt, CardArtProps>> = {
    selfFill: { label: 'Let the patient fill this in', Icon: icon(GLYPH.handOver) },
    expenses: { label: 'Add expense', Icon: icon(GLYPH.statCost) },
};

function Art({ art }: { art: WhatsNewArt }) {
    if (art === 'faq') return <FaqArt />;
    const card = CARD_ART[art];
    return card ? <CardArt {...card} /> : null;
}

function CardArt({ label, Icon }: CardArtProps) {
    const t = useT();
    return (
        <View style={[styles.art, styles.artAccent]}>
            <View style={styles.artCard}>
                <Icon size={20} stroke={color.accentText} />
                <Text variant="callout" weight="semibold" tone="accentText">
                    {t(label)}
                </Text>
            </View>
        </View>
    );
}

function FaqArt() {
    const t = useT();
    return (
        <View style={[styles.art, styles.artMuted]}>
            <View style={[styles.artCard, styles.artList]}>
                <View style={[styles.artRow, styles.artDivider]}>
                    <Text variant="callout" weight="semibold">
                        {t('FAQ')}
                    </Text>
                    <Chevron direction="forward" tone="muted" />
                </View>
                <View style={styles.artRow}>
                    <Text variant="callout" tone="muted">
                        {t("What's new")}
                    </Text>
                    <Chevron direction="forward" tone="muted" />
                </View>
            </View>
            <Text variant="footnote" tone="muted">
                {t('Settings › Help')}
            </Text>
        </View>
    );
}

const styles = StyleSheet.create({
    slide: { gap: space[4.5], paddingBottom: space[2] },
    top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: space[8] },
    close: {
        width: 44,
        height: 44,
        marginEnd: -space[2.5],
        alignItems: 'center',
        justifyContent: 'center',
    },
    pressed: { opacity: 0.6 },

    art: {
        height: 164,
        borderRadius: radius.xl2,
        alignItems: 'center',
        justifyContent: 'center',
        gap: space[2],
    },
    artAccent: { backgroundColor: color.accentSoft },
    artMuted: { backgroundColor: color.surface2 },
    artCard: {
        width: 250,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[2.5],
        paddingHorizontal: space[3.5],
        paddingVertical: space[3],
        borderRadius: radius.lg,
        backgroundColor: color.surface,
        boxShadow: shadow.card,
    },
    artList: { width: 260, flexDirection: 'column', alignItems: 'stretch', gap: 0, paddingVertical: 0 },
    artRow: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    artDivider: { borderBottomWidth: 1, borderBottomColor: color.hair },

    heading: { gap: space[1.5] },
    steps: { gap: space[2.5] },
    step: { flexDirection: 'row', alignItems: 'flex-start', gap: space[3] },
    number: {
        width: 24,
        height: 24,
        borderRadius: radius.full,
        backgroundColor: color.ink,
        alignItems: 'center',
        justifyContent: 'center',
    },
    stepText: { flex: 1 },

    faq: {
        height: 48,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: space[3.5],
        borderRadius: radius.lg,
        backgroundColor: color.canvas,
    },
    faqLabel: { flexDirection: 'row', alignItems: 'center', gap: space[2.5] },

    footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] },
    back: { paddingHorizontal: space[2] },
    next: { paddingHorizontal: space[8] },
    dots: { flexDirection: 'row', gap: space[1.5] },
    dot: { width: 6, height: 6, borderRadius: radius.full, backgroundColor: color.inkFaint },
    dotOn: { width: 18, backgroundColor: color.ink },

    overlay: { position: 'absolute', top: 0, bottom: 0, start: 0, end: 0, backgroundColor: color.canvas },
});
