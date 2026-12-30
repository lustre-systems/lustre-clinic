import { StyleSheet, View } from 'react-native';
import { useT } from '../../../i18n';
import { color, radius, space, Text } from '../../../theme';
import type { Delta } from '../stats';

export type ChartHeadProps = {
    title: string;
    figure: string;
    unit?: string;
    delta: Delta | null;
    against: string | null;
};

export function ChartHead({ title, figure, unit, delta, against }: ChartHeadProps) {
    const t = useT();
    return (
        <View style={styles.head}>
            <View style={styles.titles}>
                <Text variant="eyebrow" script="sans" weight="bold" tone="inverse" style={styles.dim}>
                    {title}
                </Text>
                <View style={styles.figure}>
                    <Text variant="display" weight="semibold" tone="inverse" testID="stats-chart-value">
                        {figure}
                    </Text>
                    {unit ? (
                        <Text variant="footnote" weight="semibold" tone="inverse" style={styles.unit}>
                            {unit}
                        </Text>
                    ) : null}
                </View>
            </View>

            {delta && against ? (
                <View
                    style={[
                        styles.delta,
                        delta.flat ? styles.deltaFlat : delta.good ? styles.deltaGood : styles.deltaBad,
                    ]}
                >
                    <Text
                        variant="footnote"
                        weight="semibold"
                        tone={delta.flat ? 'inverse' : delta.good ? 'successOnDark' : 'dueOnDark'}
                        style={delta.flat ? styles.dim : null}
                        testID="stats-chart-delta"
                    >
                        {delta.flat
                            ? t('{percent}% vs {point}', { percent: delta.percent, point: against })
                            : t('{arrow} {percent}% vs {point}', {
                                  arrow: delta.up ? '▲' : '▼',
                                  percent: delta.percent,
                                  point: against,
                              })}
                    </Text>
                </View>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    head: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: space[2],
        paddingHorizontal: space[1.5],
    },
    titles: { flexShrink: 1, gap: space[1], alignItems: 'flex-start' },
    dim: { opacity: 0.55 },
    figure: { flexDirection: 'row', alignItems: 'baseline', gap: space[1] },
    unit: { opacity: 0.6 },
    delta: { paddingVertical: space[1], paddingHorizontal: space[2], borderRadius: radius.full },
    deltaGood: { backgroundColor: color.successOnDarkSoft },
    deltaBad: { backgroundColor: color.dueOnDarkSoft },
    deltaFlat: { backgroundColor: color.onDarkTrack },
});
