// biome-ignore lint/style/noRestrictedImports: starts the hand and the ring, which run on the UI thread, when a target appears
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
    Easing,
    FadeIn,
    interpolate,
    useAnimatedStyle,
    useSharedValue,
    withDelay,
    withRepeat,
    withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { useReducedMotion } from '../../../../components/ui';
import { color, radius } from '../../../../theme';
import type { Box } from './shots';
import { BEFORE_TAP_MS } from './useDemoBeat';

const HAND_SIZE = 76;
const HAND =
    'M19.98 14.82l-.63 4.46C19.21 20.27 18.36 21 17.37 21h-6.16c-.53 0-1.29-.21-1.66-.59L5 15.62l.83-.84c.24-.24.58-.35.92-.28L10 15.24V4.5C10 3.67 10.67 3 11.5 3S13 3.67 13 4.5v6h.91c.31 0 .62.07.89.21l4.09 2.04c.77.37 1.21 1.22 1.09 2.07z';
// Where the fingertip is in the drawing.
const TIP = { x: (11.5 / 24) * HAND_SIZE, y: (3.5 / 24) * HAND_SIZE };

const DIM_REACH = 1200;
const ROOM = 5;
const RIPPLE = 90;
const PULSE_MS = 700;
const PULSES = 2;
const HALO = 14;
const ARRIVE_MS = 600;
const PRESS_MS = 180;
const HAND_FROM = 110;

/** Dims all but one part of the screen, rings it, and has a hand tap it. */
export function Spotlight({ box, taps }: { box: Box; taps: boolean }) {
    const reduced = useReducedMotion();
    const pulse = useSharedValue(0);

    useEffect(() => {
        if (reduced) return;
        const spread = withTiming(1, { duration: PULSE_MS, easing: Easing.out(Easing.quad) });
        pulse.value = withRepeat(spread, PULSES);
    }, [reduced, pulse]);

    const { width, height } = box;
    const halo = useAnimatedStyle(() => ({
        opacity: interpolate(pulse.value, [0, 1], [0.8, 0]),
        transform: [
            { scaleX: interpolate(pulse.value, [0, 1], [1, 1 + (HALO * 2) / width]) },
            { scaleY: interpolate(pulse.value, [0, 1], [1, 1 + (HALO * 2) / height]) },
        ],
    }));
    const place = {
        left: box.x - ROOM,
        top: box.y - ROOM,
        width: width + ROOM * 2,
        height: height + ROOM * 2,
    };

    return (
        <Animated.View entering={FadeIn.duration(250)} style={StyleSheet.absoluteFill}>
            <View style={[styles.ring, styles.dim, place]} />
            <Animated.View style={[styles.ring, place, halo]} />
            {taps ? <Hand x={box.x + width / 2} y={box.y + height / 2} /> : null}
        </Animated.View>
    );
}

function Hand({ x, y }: { x: number; y: number }) {
    const reduced = useReducedMotion();
    const arrived = useSharedValue(0);
    const pressed = useSharedValue(0);

    useEffect(() => {
        const pressAt = BEFORE_TAP_MS - PRESS_MS * 2;
        const arrive = withTiming(1, { duration: ARRIVE_MS, easing: Easing.out(Easing.cubic) });
        arrived.value = reduced ? 1 : withDelay(pressAt - ARRIVE_MS * 1.5, arrive);
        pressed.value = withDelay(pressAt, withTiming(1, { duration: PRESS_MS }));
    }, [reduced, arrived, pressed]);

    const hand = useAnimatedStyle(() => ({
        opacity: arrived.value,
        transform: [
            { translateY: interpolate(arrived.value, [0, 1], [HAND_FROM, 0]) },
            { scale: interpolate(pressed.value, [0, 1], [1, 0.86]) },
        ],
    }));
    const ripple = useAnimatedStyle(() => ({
        opacity: interpolate(pressed.value, [0, 0.2, 1], [0, 0.55, 0.3]),
        transform: [{ scale: interpolate(pressed.value, [0, 1], [0.3, 1]) }],
    }));

    return (
        <>
            <Animated.View style={[styles.ripple, { left: x - RIPPLE / 2, top: y - RIPPLE / 2 }, ripple]} />
            <Animated.View style={[styles.hand, { left: x - TIP.x, top: y - TIP.y }, hand]}>
                <Svg width={HAND_SIZE} height={HAND_SIZE} viewBox="0 0 24 24">
                    <Path
                        d={HAND}
                        fill={color.ink}
                        stroke={color.inverse}
                        strokeWidth={1.1}
                        strokeLinejoin="round"
                    />
                </Svg>
            </Animated.View>
        </>
    );
}

const styles = StyleSheet.create({
    ring: {
        position: 'absolute',
        borderRadius: radius.lg,
        borderWidth: 4,
        borderColor: color.accent,
    },
    dim: { boxShadow: `0 0 0 ${DIM_REACH}px ${color.scrim}` },
    ripple: {
        position: 'absolute',
        width: RIPPLE,
        height: RIPPLE,
        borderRadius: radius.full,
        backgroundColor: color.accent,
    },
    hand: { position: 'absolute', transformOrigin: 'center top' },
});
