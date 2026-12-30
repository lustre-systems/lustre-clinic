import { useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { useReducedMotion } from '../../../components/ui';
import { useT } from '../../../i18n';
import { color, radius, shadow, space, Text } from '../../../theme';
import { MoneyValue } from '../MoneyValue';
import { isMoney, METRIC_LABEL, METRICS, type Metric } from '../stats';
import { SKIN } from './skin';

const PRESSED = 0.96;
const TILE_RATIO = 1.45;

export type MetricTilesProps = {
    figures: Record<Metric, number>;
    on: readonly Metric[];
    onSelect: (metric: Metric) => void;
    /** On a wide screen all four sit in one row under the chart. */
    row?: boolean;
};

export function MetricTiles({ figures, on, onSelect, row = false }: MetricTilesProps) {
    return (
        <View style={styles.grid}>
            {METRICS.map((key) => (
                <Tile
                    key={key}
                    metric={key}
                    value={figures[key]}
                    on={on.includes(key)}
                    row={row}
                    onPress={() => onSelect(key)}
                />
            ))}
        </View>
    );
}

function Tile({
    metric,
    value,
    on,
    row,
    onPress,
}: {
    metric: Metric;
    value: number;
    on: boolean;
    row: boolean;
    onPress: () => void;
}) {
    const t = useT();
    const skin = SKIN[metric];
    const tone = on ? 'inverse' : skin.text;
    const Glyph = skin.glyph;
    const scale = useRef(new Animated.Value(1)).current;
    const reducedMotion = useReducedMotion();

    const press = (to: number) => {
        if (reducedMotion) return;
        Animated.spring(scale, { toValue: to, useNativeDriver: true, speed: 40, bounciness: 6 }).start();
    };

    return (
        <Animated.View style={[row ? styles.quarter : styles.cell, { transform: [{ scale }] }]}>
            <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={onPress}
                onPressIn={() => press(PRESSED)}
                onPressOut={() => press(1)}
                style={[
                    styles.tile,
                    row ? styles.tileRow : styles.tileShape,
                    { backgroundColor: on ? skin.solid : skin.soft, boxShadow: on ? skin.lift : shadow.card },
                ]}
                testID={`stats-tile-${metric}`}
            >
                <View style={styles.head}>
                    <Text
                        variant="eyebrow"
                        script="sans"
                        weight="bold"
                        tone={tone}
                        style={on ? styles.subOn : styles.sub}
                        numberOfLines={1}
                    >
                        {t(METRIC_LABEL[metric])}
                    </Text>
                    <Glyph size={18} color={on ? color.inverse : skin.textColor} strokeWidth={2} />
                </View>

                {isMoney(metric) ? (
                    <MoneyValue
                        amount={value}
                        variant="figure2"
                        currencyVariant="footnote"
                        weight="semibold"
                        tone={tone}
                        compact
                        currencySuffix
                        currencyStyle={styles.unit}
                    />
                ) : (
                    <Text variant="figure2" script="sans" weight="semibold" tone={tone}>
                        {String(value)}
                    </Text>
                )}

                <View style={styles.hint}>
                    {on ? <View style={styles.swatch} /> : null}
                    <Text
                        variant="footnote"
                        weight={on ? 'semibold' : 'medium'}
                        tone={tone}
                        style={on ? styles.subOn : styles.sub}
                        numberOfLines={1}
                    >
                        {t(on ? 'On the chart' : 'Tap to chart')}
                    </Text>
                </View>
            </Pressable>
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2.5] },
    cell: { flexBasis: '45%', flexGrow: 1 },
    quarter: { flex: 1, minWidth: 0 },
    tile: {
        justifyContent: 'space-between',
        gap: space[2.5],
        padding: space[5],
        borderRadius: radius.xl3,
    },
    tileShape: { aspectRatio: TILE_RATIO },
    tileRow: { minHeight: 116, padding: space[3.5] },
    sub: { opacity: 0.75 },
    subOn: { opacity: 0.85 },
    unit: { opacity: 0.6 },
    head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2] },
    hint: { flexDirection: 'row', alignItems: 'center', gap: space[1.5] },
    swatch: { width: 14, height: 3, borderRadius: radius.full, backgroundColor: color.inverse },
});
