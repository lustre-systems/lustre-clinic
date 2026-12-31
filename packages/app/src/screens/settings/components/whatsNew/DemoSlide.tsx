import { useState } from 'react';
import { type LayoutChangeEvent, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useLocale, useT } from '../../../../i18n';
import { border, color, radius, Text } from '../../../../theme';
import type { DemoArt, ShownSlide } from '../../data/whatsNew';
import { FoldingPhone } from './FoldingPhone';
import { ScreenDemo } from './ScreenDemo';
import { StepBars } from './StepBars';
import { FOLD_SHOTS, SCREEN_SHOTS } from './shots';
import { type StageSize, stageHeight } from './stage';
import { type DemoBeat, useDemoBeat } from './useDemoBeat';

/** A slide that plays the feature on the app's own screens, with one line for each step. */
export function DemoSlide({ slide, art }: { slide: ShownSlide; art: DemoArt }) {
    const t = useT();
    const beat = useDemoBeat(slide.steps.length);
    const everyStep = slide.steps.map((step) => t(step)).join(' ');

    return (
        <>
            <Text variant="callout" weight="semibold" tone="muted" accessibilityRole="header">
                {t(slide.title)}
            </Text>
            <StepBars steps={slide.steps} step={beat.step} />
            <View style={styles.step} accessible accessibilityLabel={everyStep}>
                <Animated.View key={beat.step} entering={FadeIn.duration(STEP_FADE_MS)}>
                    <Text variant="title3" weight="semibold">
                        {t(slide.steps[beat.step] ?? '')}
                    </Text>
                </Animated.View>
            </View>
            <Stage art={art} beat={beat} />
        </>
    );
}

function Stage({ art, beat }: { art: DemoArt; beat: DemoBeat }) {
    const window = useWindowDimensions();
    const [width, setWidth] = useState(0);
    const stage = { width, height: stageHeight(window.height) };

    function measure(event: LayoutChangeEvent) {
        setWidth(event.nativeEvent.layout.width);
    }

    return (
        <View
            style={styles.frame}
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
        >
            <View style={{ height: stage.height }} onLayout={measure}>
                {width > 0 ? <Demo art={art} beat={beat} stage={stage} /> : null}
            </View>
        </View>
    );
}

function Demo({ art, beat, stage }: { art: DemoArt; beat: DemoBeat; stage: StageSize }) {
    const locale = useLocale();
    if (art === 'foldable') return <FoldingPhone {...beat} stage={stage} shots={FOLD_SHOTS[locale]} />;
    return <ScreenDemo {...beat} stage={stage} shots={SCREEN_SHOTS[art][locale]} />;
}

const TWO_LINES = 52;
const STEP_FADE_MS = 300;

const styles = StyleSheet.create({
    // The captures are already in the phone's language, so nothing in here is flipped for Arabic.
    frame: {
        direction: 'ltr',
        overflow: 'hidden',
        borderRadius: radius.xl2,
        borderWidth: border.hair,
        borderColor: color.line,
        backgroundColor: color.accentSoft,
    },
    // The sheet must not change height as the steps go by.
    step: { minHeight: TWO_LINES },
});
