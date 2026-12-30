import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SIDE_ROOM, size, space } from '../../theme';
import { usePanes } from './usePanes';

const CARD_INSET = space[2.5] + size.gutter;

/** Rows level with the side tabs stop short of them. Everywhere else the card keeps its full width. */
export function BesideTabs({
    children,
    inset = CARD_INSET,
}: {
    children: ReactNode;
    /** How far in from the edge of the screen these rows already end. */
    inset?: number;
}) {
    const { bar } = usePanes();
    return <View style={[styles.rows, bar === 'side' && { marginEnd: SIDE_ROOM - inset }]}>{children}</View>;
}

const styles = StyleSheet.create({
    rows: { gap: space[4] },
});
