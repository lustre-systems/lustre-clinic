import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '../i18n';
import { color, radius, size, space, Text } from '../theme';

export function GateLayout({
    clinicName,
    tile,
    glyph,
    title,
    body,
    children,
    footer,
    testID,
}: {
    clinicName: string;
    tile: string;
    glyph: ReactNode;
    title: string;
    body: string;
    children?: ReactNode;
    footer?: ReactNode;
    testID?: string;
}) {
    const t = useT();
    const insets = useSafeAreaInsets();
    return (
        <ScrollView
            style={styles.root}
            contentContainerStyle={[styles.content, { paddingBottom: space[7] + insets.bottom }]}
            testID={testID}
        >
            <View style={styles.top}>
                <Text variant="body" weight="semibold" numberOfLines={1}>
                    {clinicName}
                </Text>
            </View>

            <View style={styles.middle}>
                <View style={[styles.tile, { backgroundColor: tile }]}>{glyph}</View>
                <View style={styles.words}>
                    <Text variant="title" weight="semibold" accessibilityRole="header">
                        {t(title)}
                    </Text>
                    <Text variant="body" tone="ink2">
                        {t(body)}
                    </Text>
                </View>
                {children}
            </View>

            {footer}
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: color.canvas },
    content: {
        flexGrow: 1,
        paddingTop: space[5],
        paddingHorizontal: space[6],
    },
    top: { minHeight: size.row, justifyContent: 'center' },
    middle: { flex: 1, justifyContent: 'center', gap: space[5], paddingVertical: space[6] },
    tile: {
        width: 64,
        height: 64,
        borderRadius: space[5],
        alignItems: 'center',
        justifyContent: 'center',
    },
    words: { gap: space[2.5] },
});

export const gateStyles = StyleSheet.create({
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        paddingVertical: space[3.5],
        paddingHorizontal: space[4],
        borderRadius: radius.lg,
        backgroundColor: color.surface,
    },
    actions: { gap: space[2], paddingTop: space[2] },
});
