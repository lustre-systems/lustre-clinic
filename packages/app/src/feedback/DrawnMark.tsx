// biome-ignore lint/style/noRestrictedImports: starts the drawing, which runs on the UI thread, when the mark appears
import { useEffect } from 'react';
import { type StyleProp, StyleSheet, type ViewStyle } from 'react-native';
import Animated, {
    Easing,
    interpolate,
    useAnimatedProps,
    useAnimatedStyle,
    useSharedValue,
    withDelay,
    withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { useReducedMotion } from '../components/ui';
import { radius } from '../theme';

const AnimatedPath = Animated.createAnimatedComponent(Path);

type Shape = 'check' | 'alert';

const SHAPE: Record<Shape, { path: string; length: number }> = {
    check: { path: 'M5 12.5 L9.75 17.25 L19 7.75', length: 20 },
    alert: { path: 'M12 5.5 L12 13.5 M12 18 L12 18.01', length: 8.1 },
};

const POP_MS = 260;
const DRAW_MS = 300;
const DRAW_AFTER_MS = 90;
const NUDGE = 3;
const POP = Easing.bezier(0.22, 0.9, 0.3, 1);
const DRAW = Easing.out(Easing.quad);

export type DrawnMarkProps = {
    shape: Shape;
    size: number;
    stroke: string;
    fill: string;
    /** Wait for the surface it sits on to arrive. */
    delay?: number;
    style?: StyleProp<ViewStyle>;
};

/** A disc that pops in while its check, or exclamation mark, is drawn. Plays each time it mounts. */
export function DrawnMark({ shape, size, stroke, fill, delay = 0, style }: DrawnMarkProps) {
    const reduced = useReducedMotion();
    const pop = useSharedValue(0);
    const draw = useSharedValue(0);
    const { path, length } = SHAPE[shape];
    const nudge = shape === 'alert' ? NUDGE : 0;

    useEffect(() => {
        if (reduced) {
            pop.value = 1;
            draw.value = 1;
            return;
        }
        const popIn = withTiming(1, { duration: POP_MS, easing: POP });
        const drawIn = withTiming(1, { duration: DRAW_MS, easing: DRAW });
        pop.value = withDelay(delay, popIn);
        draw.value = withDelay(delay + DRAW_AFTER_MS, drawIn);
    }, [reduced, delay, pop, draw]);

    const disc = useAnimatedStyle(() => ({
        opacity: pop.value,
        transform: [
            {
                translateX: interpolate(
                    draw.value,
                    [0, 0.25, 0.5, 0.75, 1],
                    [0, -nudge, nudge, -nudge / 2, 0],
                ),
            },
            { scale: interpolate(pop.value, [0, 1], [0.6, 1]) },
        ],
    }));
    const line = useAnimatedProps(() => ({
        strokeDashoffset: length * (1 - draw.value),
        // A round cap shows as a dot even when none of the line is drawn.
        strokeOpacity: draw.value === 0 ? 0 : 1,
    }));

    return (
        <Animated.View
            style={[styles.disc, { width: size, height: size, backgroundColor: fill }, disc, style]}
        >
            <Svg width={size * 0.56} height={size * 0.56} viewBox="0 0 24 24">
                <AnimatedPath
                    d={path}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={3}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray={[length, length]}
                    animatedProps={line}
                />
            </Svg>
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    disc: { alignItems: 'center', justifyContent: 'center', borderRadius: radius.full },
});
