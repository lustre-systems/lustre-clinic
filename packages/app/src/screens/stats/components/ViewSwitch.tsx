import { Pressable, StyleSheet, View } from 'react-native';
import { GLYPH } from '../../../components/domain';
import { useT } from '../../../i18n';
import { color, radius, shadow, size, space } from '../../../theme';

export type StatsView = 'chart' | 'table';

const VIEWS = [
    { key: 'chart', label: 'Chart', Glyph: GLYPH.stats },
    { key: 'table', label: 'Table', Glyph: GLYPH.table },
] as const;

export function ViewSwitch({ value, onChange }: { value: StatsView; onChange: (view: StatsView) => void }) {
    const t = useT();
    return (
        <View style={styles.track} accessibilityRole="tablist">
            {VIEWS.map(({ key, label, Glyph }) => {
                const on = key === value;
                return (
                    <Pressable
                        key={key}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: on }}
                        accessibilityLabel={t(label)}
                        onPress={() => onChange(key)}
                        style={[styles.side, on && styles.on]}
                        testID={`stats-view-${key}`}
                    >
                        <Glyph size={18} color={on ? color.ink : color.muted} strokeWidth={2} />
                    </Pressable>
                );
            })}
        </View>
    );
}

const styles = StyleSheet.create({
    track: {
        flexDirection: 'row',
        padding: space[0.5],
        borderRadius: radius.full,
        backgroundColor: color.surface2,
    },
    side: {
        width: 48,
        height: size.row - space[1],
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radius.full,
    },
    on: { backgroundColor: color.surface, boxShadow: shadow.pill },
});
