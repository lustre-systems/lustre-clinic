// biome-ignore lint/style/noRestrictedImports: starts the folding, which runs on the UI thread, when the step changes
import { useEffect } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, {
    Easing,
    interpolate,
    useAnimatedStyle,
    useSharedValue,
    withTiming,
} from 'react-native-reanimated';
import { useReducedMotion } from '../../../../components/ui';
import { color, radius, shadow } from '../../../../theme';
import { Spotlight } from './Spotlight';
import { type Box, type FoldShots, OPEN_WIDTH } from './shots';
import type { StageSize } from './stage';
import type { DemoBeat } from './useDemoBeat';

const LEAF_RATIO = 1080 / 2400;
const MARGIN = 14;
const BEZEL = 4;
const PERSPECTIVE = 1400;
const FOLD_MS = 1000;
const FADE_MS = 260;
const TURN = Easing.bezier(0.6, 0, 0.2, 1);

export type FoldingPhoneProps = DemoBeat & { shots: FoldShots; stage: StageSize };

/** A phone showing real captures: it unfolds, a patient opens beside the list, then Stats. */
export function FoldingPhone({ shots, stage, step, tapped }: FoldingPhoneProps) {
    const reduced = useReducedMotion();
    const open = useSharedValue(0);
    const unfolded = step > 0 || tapped;
    const leaf = leafSize(stage);
    const leafWidth = leaf.width;
    const inner = [shots.list, shots.patient, shots.stats];
    const shown = shownInside(shots, step, tapped);

    useEffect(() => {
        const target = unfolded ? 1 : 0;
        open.value = reduced ? target : withTiming(target, { duration: FOLD_MS, easing: TURN });
    }, [unfolded, reduced, open]);

    const phone = useAnimatedStyle(() => ({
        transform: [{ translateX: interpolate(open.value, [0, 1], [leafWidth / 2, 0]) }],
    }));
    const turn = useAnimatedStyle(() => ({
        transform: [
            { perspective: PERSPECTIVE },
            { rotateY: `${interpolate(open.value, [0, 1], [-180, 0])}deg` },
        ],
    }));
    // Each side of the turning half shows only while it faces the viewer.
    const inside = useAnimatedStyle(() => ({ opacity: open.value > 0.5 ? 1 : 0 }));
    const cover = useAnimatedStyle(() => ({ opacity: open.value > 0.5 ? 0 : 1 }));

    return (
        <View style={styles.stage}>
            <Animated.View style={[{ width: leaf.width * 2, height: leaf.height }, phone]}>
                <View style={[styles.half, styles.leftHalf, leaf]}>
                    <InnerScreen images={inner} shown={shown} leaf={leaf} left={-BEZEL} />
                </View>
                <Animated.View style={[styles.turning, leaf, { left: leaf.width }, turn]}>
                    <Animated.View style={[styles.half, styles.rightHalf, leaf, inside]}>
                        <InnerScreen images={inner} shown={shown} leaf={leaf} left={-leaf.width} />
                    </Animated.View>
                    <Animated.View style={[styles.half, styles.cover, leaf, cover]}>
                        <Image source={shots.folded} fadeDuration={0} style={styles.image} />
                    </Animated.View>
                </Animated.View>
                {step === 1 && !tapped ? <Spotlight box={onPhone(shots.target, leaf)} taps /> : null}
            </Animated.View>
        </View>
    );
}

function shownInside(shots: FoldShots, step: number, tapped: boolean): number {
    if (step === 2) return shots.stats;
    return step === 1 && tapped ? shots.patient : shots.list;
}

/** One half of the unfolded screen: the whole capture, moved so that half shows. */
function InnerScreen({
    images,
    shown,
    leaf,
    left,
}: {
    images: readonly number[];
    shown: number;
    leaf: StageSize;
    left: number;
}) {
    const place = { left, top: -BEZEL, width: leaf.width * 2, height: leaf.height };
    return images.map((image) => (
        <View key={image} style={[styles.layer, place]}>
            <Layer image={image} visible={image === shown} />
        </View>
    ));
}

function Layer({ image, visible }: { image: number; visible: boolean }) {
    const fade = useAnimatedStyle(() => ({
        opacity: withTiming(visible ? 1 : 0, { duration: FADE_MS }),
    }));
    return (
        <Animated.View style={[styles.image, fade]}>
            <Image source={image} fadeDuration={0} style={styles.image} />
        </Animated.View>
    );
}

function leafSize(stage: StageSize): StageSize {
    const byWidth = (stage.width - MARGIN * 2) / 2 / LEAF_RATIO;
    const height = Math.min(stage.height - MARGIN * 2, byWidth);
    return { width: height * LEAF_RATIO, height };
}

function onPhone(target: Box, leaf: StageSize): Box {
    const scale = (leaf.width * 2) / OPEN_WIDTH;
    return {
        x: target.x * scale,
        y: target.y * scale,
        width: target.width * scale,
        height: target.height * scale,
    };
}

const styles = StyleSheet.create({
    stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    half: {
        position: 'absolute',
        top: 0,
        left: 0,
        overflow: 'hidden',
        borderWidth: BEZEL,
        borderColor: color.ink,
        backgroundColor: color.canvas,
        boxShadow: shadow.card,
    },
    leftHalf: { borderRightWidth: 0, borderTopLeftRadius: radius.xl2, borderBottomLeftRadius: radius.xl2 },
    rightHalf: { borderLeftWidth: 0, borderTopRightRadius: radius.xl2, borderBottomRightRadius: radius.xl2 },
    turning: { position: 'absolute', top: 0, transformOrigin: 'left center' },
    // The back of the turning half: seen from behind, so drawn mirrored to read the right way round.
    cover: { borderRadius: radius.xl2, transform: [{ scaleX: -1 }] },
    layer: { position: 'absolute' },
    image: { width: '100%', height: '100%' },
});
