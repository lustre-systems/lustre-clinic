import { useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { GLYPH, icon } from '../../../components/domain';
import { useT } from '../../../i18n';
import { border, color, radius, size, space, Text } from '../../../theme';

const HOLD_MS = 1500;

const LockIcon = icon(GLYPH.lock, { width: 1.8 });

type HoldToReviewProps = {
    onDone: () => void;
    compact?: boolean;
    testID?: string;
};

export function HoldToReview({ onDone, compact = false, testID }: HoldToReviewProps) {
    const t = useT();
    const held = useRef(new Animated.Value(0)).current;
    const running = useRef<Animated.CompositeAnimation | null>(null);

    function start() {
        running.current?.stop();
        const hold = Animated.timing(held, {
            toValue: 1,
            duration: HOLD_MS,
            easing: Easing.linear,
            useNativeDriver: false,
        });
        running.current = hold;
        hold.start(({ finished }) => {
            if (!finished || running.current !== hold) return;
            running.current = null;
            held.setValue(0);
            onDone();
        });
    }

    function release() {
        running.current?.stop();
        running.current = null;
        Animated.timing(held, { toValue: 0, duration: 160, useNativeDriver: false }).start();
    }

    const width = held.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });
    const label = t('Press and hold to review');

    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityHint={t('For the desk')}
            onPressIn={start}
            onPressOut={release}
            onLongPress={() => undefined}
            delayLongPress={HOLD_MS * 2}
            hitSlop={compact ? 8 : 0}
            style={compact ? styles.corner : styles.bar}
            testID={testID}
        >
            <Animated.View pointerEvents="none" style={[styles.fill, { width }]} />
            <View style={styles.face}>
                <LockIcon size={compact ? 16 : 18} stroke={color.ink2} />
                {compact ? null : (
                    <Text variant="body" weight="semibold" tone="ink2">
                        {label}
                    </Text>
                )}
            </View>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    bar: {
        height: size.button,
        borderRadius: radius.lg,
        borderWidth: border.thick,
        borderStyle: 'dashed',
        borderColor: color.outline,
        backgroundColor: color.canvas,
        overflow: 'hidden',
        justifyContent: 'center',
    },
    corner: {
        width: size.row,
        height: size.row,
        borderRadius: radius.full,
        borderWidth: border.hair,
        borderColor: color.line,
        backgroundColor: color.canvas,
        overflow: 'hidden',
        justifyContent: 'center',
    },
    fill: {
        position: 'absolute',
        top: 0,
        bottom: 0,
        start: 0,
        backgroundColor: color.line,
    },
    face: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: space[2.5],
    },
});
