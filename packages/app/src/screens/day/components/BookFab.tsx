import { Pressable, StyleSheet } from 'react-native';
import { noteBlockedWrite, useWritesPaused } from '../../../components/ui';
import { color, radius, shadow, size, space } from '../../../theme';
import { PlusIcon } from './icons';

export type BookFabProps = {
    onPress: () => void;
};

export function BookFab({ onPress }: BookFabProps) {
    const paused = useWritesPaused();
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel="Book an appointment or a walk-in"
            accessibilityState={{ disabled: paused }}
            onPress={paused ? () => noteBlockedWrite('booking') : onPress}
            style={({ pressed }) => [styles.fab, paused && styles.paused, pressed && styles.pressed]}
            testID="book-fab"
        >
            <PlusIcon size={24} stroke={paused ? color.muted : color.inverse} />
        </Pressable>
    );
}

const FAB = 52;

const styles = StyleSheet.create({
    fab: {
        position: 'absolute',
        end: size.gutter,
        bottom: space[6],
        width: FAB,
        height: FAB,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radius.full,
        backgroundColor: color.accent,
        boxShadow: shadow.fab,
    },
    paused: { backgroundColor: color.line, boxShadow: 'none' },
    pressed: { opacity: 0.9 },
});
