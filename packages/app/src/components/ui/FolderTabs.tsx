import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useT } from '../../i18n';
import { color, radius, space, Text } from '../../theme';

export type FolderTab<T extends string> = {
    value: T;
    label: string;
    count?: number;
    icon?: (selected: boolean) => ReactNode;
    /** Share of the width against the other tabs, for a longer word. */
    grow?: number;
};

export type FolderTabsProps<T extends string> = {
    tabs: readonly FolderTab<T>[];
    value: T;
    onChange: (value: T) => void;
    accessibilityLabel: string;
    children: ReactNode;
    testID?: string;
};

/** Tabs along the top of a card, where the open one is part of the card. */
export function FolderTabs<T extends string>({
    tabs,
    value,
    onChange,
    accessibilityLabel,
    children,
    testID,
}: FolderTabsProps<T>) {
    const t = useT();
    const first = tabs[0]?.value === value;
    const last = tabs.at(-1)?.value === value;
    return (
        <View testID={testID}>
            <View accessibilityRole="tablist" accessibilityLabel={t(accessibilityLabel)} style={styles.tabs}>
                {tabs.map((tab) => {
                    const selected = tab.value === value;
                    const tone = selected ? 'ink' : 'ink2';
                    return (
                        <Pressable
                            key={tab.value}
                            accessibilityRole="tab"
                            accessibilityState={{ selected }}
                            onPress={() => onChange(tab.value)}
                            style={[styles.tab, { flex: tab.grow ?? 1 }, selected && styles.open]}
                            testID={testID ? `${testID}-${tab.value}` : undefined}
                        >
                            {tab.icon?.(selected)}
                            <Text
                                variant="body"
                                weight={selected ? 'bold' : 'semibold'}
                                tone={tone}
                                numberOfLines={1}
                                style={styles.label}
                            >
                                {t(tab.label)}
                            </Text>
                            {tab.count === undefined ? null : (
                                <Text variant="body" weight="bold" tone={tone}>
                                    {String(tab.count)}
                                </Text>
                            )}
                        </Pressable>
                    );
                })}
            </View>
            <View style={[styles.card, first && styles.underFirst, last && styles.underLast]}>
                {children}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    tabs: { flexDirection: 'row' },
    tab: {
        minWidth: 0,
        minHeight: 54,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: space[2],
        paddingHorizontal: space[3],
        borderTopStartRadius: radius.xl2,
        borderTopEndRadius: radius.xl2,
    },
    open: { backgroundColor: color.surface },
    label: { flexShrink: 1 },
    card: {
        paddingHorizontal: space[4],
        borderRadius: radius.xl2,
        backgroundColor: color.surface,
        overflow: 'hidden',
    },
    underFirst: { borderTopStartRadius: 0 },
    underLast: { borderTopEndRadius: 0 },
});
