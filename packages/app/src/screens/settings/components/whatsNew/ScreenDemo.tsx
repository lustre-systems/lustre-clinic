import { Image, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { Spotlight } from './Spotlight';
import { type Box, SHOT_RATIO, SHOT_WIDTH, type Shot } from './shots';
import type { StageSize } from './stage';
import type { DemoBeat } from './useDemoBeat';

const FADE_MS = 260;

export type ScreenDemoProps = DemoBeat & { shots: readonly Shot[]; stage: StageSize };

/** Real captures of the app, one step after the other: each tap leads to the next capture. */
export function ScreenDemo({ shots, stage, step, tapped }: ScreenDemoProps) {
    const taps = shots[step]?.taps ?? false;
    const landed = tapped && taps;
    const shown = landed ? step + 1 : step;
    const pointed = landed ? undefined : shots[step];

    return (
        <View style={styles.fill}>
            {shots.map((shot, index) => (
                <Capture key={shot.image} shot={shot} stage={stage} visible={index === shown} />
            ))}
            {pointed ? <Spotlight key={step} box={onStage(pointed, stage)} taps={taps} /> : null}
        </View>
    );
}

function Capture({ shot, stage, visible }: { shot: Shot; stage: StageSize; visible: boolean }) {
    const fade = useAnimatedStyle(() => ({
        opacity: withTiming(visible ? 1 : 0, { duration: FADE_MS }),
    }));
    const height = stage.width * SHOT_RATIO;
    const top = -scrolled(shot, stage);
    return (
        <Animated.View style={[styles.capture, { top, width: stage.width, height }, fade]}>
            <Image source={shot.image} fadeDuration={0} style={styles.image} />
        </Animated.View>
    );
}

/** How far down the capture the stage looks, to have the target in its middle. */
function scrolled({ target, look }: Shot, stage: StageSize): number {
    const scale = stage.width / SHOT_WIDTH;
    const middle = (look ?? target.y + target.height / 2) * scale;
    const furthest = Math.max(stage.width * SHOT_RATIO - stage.height, 0);
    return Math.min(Math.max(middle - stage.height / 2, 0), furthest);
}

function onStage(shot: Shot, stage: StageSize): Box {
    const { target } = shot;
    const scale = stage.width / SHOT_WIDTH;
    return {
        x: target.x * scale,
        y: target.y * scale - scrolled(shot, stage),
        width: target.width * scale,
        height: target.height * scale,
    };
}

const styles = StyleSheet.create({
    fill: { flex: 1 },
    capture: { position: 'absolute', left: 0 },
    image: { width: '100%', height: '100%' },
});
