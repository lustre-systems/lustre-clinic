import type { ReactNode } from 'react';
// biome-ignore lint/style/noRestrictedImports: runs the slide `Animated.timing` and unmounts on its completion callback — the exit has to finish before the pane leaves the tree
import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useIsRTL } from '../../i18n';
import { color, SIDE_ROOM, size } from '../../theme';
import { useDetailCard } from './DetailCard';
import { duration, easing } from './motion';
import { usePanes } from './usePanes';
import { useReducedMotion } from './useReducedMotion';

export type PushViewProps = {
    visible: boolean;
    /** On a wide screen, sit in the card beside the list instead of covering it. */
    beside?: boolean;
    /** A page with two columns of its own, which wants more than one readable column of width. */
    broad?: boolean;
    children: ReactNode;
    onClosed?: () => void;
    testID?: string;
};

export function PushView({
    visible,
    beside = false,
    broad = false,
    children,
    onClosed,
    testID,
}: PushViewProps) {
    const isRTL = useIsRTL();
    const progress = useRef(new Animated.Value(0)).current;
    const [mounted, setMounted] = useState(visible);
    const reducedMotion = useReducedMotion();
    const window = useWindowDimensions();
    const panes = usePanes();
    const inPane = beside && panes.wide;
    const card = useDetailCard();

    const still = useRef(inPane);
    still.current = inPane;

    const closed = useRef(onClosed);
    closed.current = onClosed;

    useEffect(() => {
        if (visible) setMounted(true);
        const animation = Animated.timing(progress, {
            toValue: visible ? 1 : 0,
            duration: reducedMotion || still.current ? 0 : duration.push,
            easing: easing.sheet,
            useNativeDriver: true,
        });
        animation.start(({ finished }) => {
            if (!finished || visible) return;
            setMounted(false);
            closed.current?.();
        });
        return () => animation.stop();
    }, [visible, progress, reducedMotion]);

    if (!mounted) return null;

    const offscreen = isRTL ? -window.width : window.width;

    return (
        <Animated.View
            style={[
                styles.pane,
                inPane && card,
                {
                    transform: [
                        {
                            translateX: progress.interpolate({
                                inputRange: [0, 1],
                                outputRange: [offscreen, 0],
                            }),
                        },
                    ],
                },
            ]}
            testID={testID}
        >
            <View
                style={[
                    styles.column,
                    broad && styles.broad,
                    !beside && { paddingBottom: panes.foot },
                    !beside && !broad && panes.bar === 'side' && styles.clearOfTabs,
                ]}
            >
                {children}
            </View>
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    pane: { position: 'absolute', top: 0, bottom: 0, start: 0, end: 0, backgroundColor: color.canvas },
    column: { flex: 1, width: '100%', maxWidth: size.column, alignSelf: 'center' },
    broad: { maxWidth: size.broad },
    clearOfTabs: { maxWidth: '100%', paddingHorizontal: SIDE_ROOM - size.gutter },
});
