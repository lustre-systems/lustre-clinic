// biome-ignore lint/style/noRestrictedImports: starts the bar, which fills on the UI thread, when its step starts
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useReducedMotion } from '../../../../components/ui';
import { useIsRTL } from '../../../../i18n';
import { color, radius, space } from '../../../../theme';
import { STEP_MS } from '../../data/whatsNew';

/** One bar for each step. The current one fills until the next step starts. */
export function StepBars({ steps, step }: { steps: readonly string[]; step: number }) {
    return (
        <View style={styles.bars} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {steps.map((words, index) => (
                <View key={words} style={styles.track}>
                    {index < step ? <View style={styles.fill} /> : null}
                    {index === step ? <FillingBar /> : null}
                </View>
            ))}
        </View>
    );
}

function FillingBar() {
    const isRTL = useIsRTL();
    const reduced = useReducedMotion();
    const filled = useSharedValue(0);

    useEffect(() => {
        filled.value = reduced ? 1 : withTiming(1, { duration: STEP_MS, easing: Easing.linear });
    }, [reduced, filled]);

    const fill = useAnimatedStyle(() => ({ transform: [{ scaleX: filled.value }] }));
    return <Animated.View style={[styles.fill, isRTL ? styles.fromRight : styles.fromLeft, fill]} />;
}

const styles = StyleSheet.create({
    bars: { flexDirection: 'row', gap: space[1.5] },
    track: {
        flex: 1,
        height: 5,
        overflow: 'hidden',
        borderRadius: radius.full,
        backgroundColor: color.line,
    },
    fill: { flex: 1, borderRadius: radius.full, backgroundColor: color.accent },
    fromLeft: { transformOrigin: 'left center' },
    fromRight: { transformOrigin: 'right center' },
});
