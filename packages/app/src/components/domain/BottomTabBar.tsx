import { type Role, seesStats } from '@lustre/shared';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '../../i18n';
import { border, color, radius, size, space, Text } from '../../theme';
import { useKeyboardHeight } from '../ui';
import { GLYPH, type Glyph } from './icons';

export type TabKey = 'day' | 'patients' | 'stats' | 'settings';

export type BottomTabBarProps = {
    active: TabKey;
    role: Role;
    granted: Role | null;
    solo?: boolean;
    onChange: (tab: TabKey) => void;
};

export function showsStats(granted: Role | null, view: Role): boolean {
    if (granted === null) return seesStats(null) && view !== 'secretary';
    return seesStats(granted);
}

const SIZE = 22;
const STROKE = 2;

const ROLE_ICON: Record<Role, Glyph> = {
    admin: GLYPH.roles,
    doctor: GLYPH.procedure,
    secretary: GLYPH.desk,
};

const ROLE_LABEL: Record<Role, string> = {
    admin: 'Admin',
    doctor: 'Doctor',
    secretary: 'Secretary',
};

const TAB_ICON: Record<Exclude<TabKey, 'settings'>, Glyph> = {
    day: GLYPH.day,
    patients: GLYPH.patients,
    stats: GLYPH.stats,
};

type Tab = { key: TabKey; label: string; Glyph: Glyph };

export function tabsFor(role: Role, granted: Role | null, solo = false): Tab[] {
    const every: Tab[] = [
        { key: 'day', label: 'Day', Glyph: TAB_ICON.day },
        { key: 'patients', label: 'Patients', Glyph: TAB_ICON.patients },
        { key: 'stats', label: 'Stats', Glyph: TAB_ICON.stats },
        {
            key: 'settings',
            label: solo ? 'Settings' : ROLE_LABEL[role],
            Glyph: solo ? GLYPH.clinic : ROLE_ICON[role],
        },
    ];
    return every.filter((tab) => tab.key !== 'stats' || showsStats(granted, role));
}

export function BottomTabBar({ active, role, granted, solo = false, onChange }: BottomTabBarProps) {
    const t = useT();
    const insets = useSafeAreaInsets();
    const keyboard = useKeyboardHeight();

    if (keyboard > 0) return null;

    return (
        <View style={[styles.bar, { paddingBottom: space[3] + insets.bottom }]} testID="tab-bar">
            {tabsFor(role, granted, solo).map((tab) => {
                const selected = tab.key === active;
                const stroke = selected ? color.ink : color.muted;
                return (
                    <Pressable
                        key={tab.key}
                        accessibilityRole="tab"
                        accessibilityState={{ selected }}
                        accessibilityLabel={t(tab.label)}
                        onPress={() => onChange(tab.key)}
                        style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
                        testID={`tab-${tab.key}`}
                    >
                        <tab.Glyph size={SIZE} color={stroke} strokeWidth={STROKE} />
                        <Text
                            variant="caption"
                            weight={selected ? 'semibold' : 'medium'}
                            tone={selected ? 'ink' : 'muted'}
                        >
                            {t(tab.label)}
                        </Text>
                    </Pressable>
                );
            })}
        </View>
    );
}

const styles = StyleSheet.create({
    bar: {
        flexDirection: 'row',
        alignItems: 'stretch',
        paddingTop: space[2.5],
        backgroundColor: color.canvas,
        borderTopWidth: border.hair,
        borderTopColor: color.line,
    },
    tab: {
        flex: 1,
        minHeight: size.row,
        alignItems: 'center',
        justifyContent: 'center',
        gap: space[1.5],
        paddingVertical: space[1],
        borderRadius: radius.md,
    },
    pressed: { backgroundColor: color.surface2 },
});
