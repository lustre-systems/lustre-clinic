import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { color, radius, shadow, space } from '../../theme';
import { usePanes } from './usePanes';

/** The white card beside the list. On a phone the same views fill the screen, so a fold only restyles them. */
export function useDetailCard() {
    const panes = usePanes();
    if (!panes.wide) return null;
    return [styles.card, { start: panes.list + space[1], bottom: panes.foot || space[3] }];
}

export function DetailCard({ children, testID }: { children: ReactNode; testID?: string }) {
    return (
        <View style={useDetailCard()} testID={testID}>
            {children}
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        position: 'absolute',
        top: space[1],
        end: space[2.5],
        overflow: 'hidden',
        borderRadius: radius.xl4,
        backgroundColor: color.surface,
        boxShadow: shadow.detail,
    },
});
