import type { Role } from '@lustre/shared';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '../../i18n';
import { type BarPlace, border, color, float, gradient, radius, shadow, space, Text } from '../../theme';
import { noteBlockedWrite, useKeyboardHeight, useWritesPaused } from '../ui';
import { type TabKey, tabsFor } from './BottomTabBar';
import { GLYPH } from './icons';

export type FloatingTabsProps = {
    place: BarPlace;
    active: TabKey;
    role: Role;
    granted: Role | null;
    solo?: boolean;
    onChange: (tab: TabKey) => void;
    /** Left out for a doctor, who does not book. */
    onBook?: () => void;
};

const SIZE = 22;
const STROKE = 2;

/** The tabs on a wide screen: icons by the thumb on an open foldable, named along the bottom of a tablet. */
export function FloatingTabs({
    place,
    active,
    role,
    granted,
    solo = false,
    onChange,
    onBook,
}: FloatingTabsProps) {
    const t = useT();
    const insets = useSafeAreaInsets();
    const keyboard = useKeyboardHeight();
    if (keyboard > 0) return null;

    const side = place === 'side';
    return (
        <View
            pointerEvents="box-none"
            style={[
                styles.float,
                side
                    ? [styles.side, { bottom: Math.max(float.lift, insets.bottom + float.item) }]
                    : [styles.bottom, { bottom: float.rise + insets.bottom }],
            ]}
            testID="tab-bar"
        >
            <View style={[styles.pill, side ? styles.pillSide : styles.pillBottom]}>
                {tabsFor(role, granted, solo).map(({ key, label, Glyph }) => {
                    const selected = key === active;
                    return (
                        <Pressable
                            key={key}
                            accessibilityRole="tab"
                            accessibilityState={{ selected }}
                            accessibilityLabel={t(label)}
                            hitSlop={side ? { left: space[2.5], right: space[2.5] } : undefined}
                            onPress={() => onChange(key)}
                            style={side ? styles.slotSide : styles.slotBottom}
                            testID={`tab-${key}`}
                        >
                            {({ pressed }) => (
                                <View
                                    // Android squares off a view that gains its background later, so a pick is a new one.
                                    key={selected ? 'on' : 'off'}
                                    style={[
                                        side ? styles.dot : styles.named,
                                        selected && styles.on,
                                        pressed && !selected && styles.pressed,
                                    ]}
                                >
                                    <Glyph
                                        size={SIZE}
                                        color={selected ? color.ink : color.onDarkSoft}
                                        strokeWidth={STROKE}
                                    />
                                    {side ? null : (
                                        <Text
                                            variant="footnote"
                                            weight={selected ? 'semibold' : 'medium'}
                                            numberOfLines={1}
                                            style={{ color: selected ? color.ink : color.onDarkSoft }}
                                        >
                                            {t(label)}
                                        </Text>
                                    )}
                                </View>
                            )}
                        </Pressable>
                    );
                })}
            </View>
            {onBook ? <Book size={side ? float.item : float.bar} onPress={onBook} /> : null}
        </View>
    );
}

function Book({ size, onPress }: { size: number; onPress: () => void }) {
    const t = useT();
    const paused = useWritesPaused();
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Book an appointment or a walk-in')}
            accessibilityState={{ disabled: paused }}
            onPress={paused ? () => noteBlockedWrite('booking') : onPress}
            style={({ pressed }) => [
                styles.book,
                { width: size, height: size },
                paused && styles.bookPaused,
                pressed && styles.bookPressed,
            ]}
            testID="book-fab"
        >
            <GLYPH.add size={24} color={paused ? color.muted : color.inverse} strokeWidth={2.4} />
        </Pressable>
    );
}

const styles = StyleSheet.create({
    float: { position: 'absolute', alignItems: 'center', gap: float.gap },
    side: { end: float.side },
    bottom: { start: 0, end: 0, flexDirection: 'row', justifyContent: 'center' },
    pill: {
        borderWidth: border.hair,
        borderColor: color.onDarkHair,
        borderRadius: radius.full,
        backgroundColor: color.ink,
        experimental_backgroundImage: gradient.float,
        boxShadow: shadow.float,
    },
    pillSide: { width: float.item },
    pillBottom: { flexDirection: 'row', height: float.bar, paddingHorizontal: space[1] },
    slotSide: { height: float.item, alignItems: 'center', justifyContent: 'center' },
    slotBottom: { width: float.tab, alignItems: 'center', justifyContent: 'center' },
    dot: {
        width: float.dot,
        height: float.dot,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radius.full,
    },
    named: {
        alignSelf: 'stretch',
        height: float.item,
        alignItems: 'center',
        justifyContent: 'center',
        gap: space[0.5],
        borderRadius: radius.full,
    },
    on: { backgroundColor: color.surface },
    pressed: { backgroundColor: color.onDarkLine },
    book: {
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radius.full,
        backgroundColor: color.accent,
        boxShadow: shadow.fab,
    },
    bookPaused: { backgroundColor: color.line, boxShadow: 'none' },
    bookPressed: { opacity: 0.9 },
});
