import { useState } from 'react';
import { type LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { usePanes } from '../../../components/ui';
import { useIsRTL, useLocale, useT } from '../../../i18n';
import { color, gradient, radius, shadow, space, Text } from '../../../theme';
import { currencyOf, formatEgp } from '../money';
import { type Delta, labelsApart, METRIC_LABEL, pairPoints } from '../stats';
import { ChartHead } from './ChartHead';
import { chartHeight } from './skin';

const START = 18;
const END = 84;
const TOP = 16;
const BOTTOM = 30;
const HIT = 44;
const LABEL_LIFT = 15;
const LABEL_GAP = 14;
const LABEL_ROOM = 34;

export type PairChartProps = {
    name: string;
    profit: number;
    delta: Delta | null;
    against: string | null;
    revenue: readonly number[];
    cost: readonly number[];
    labels: readonly string[];
    selected: number;
    onSelect: (index: number) => void;
};

/** Revenue over cost. What is between the lines is the profit in the headline. */
export function PairChart({
    name,
    profit,
    delta,
    against,
    revenue,
    cost,
    labels,
    selected,
    onSelect,
}: PairChartProps) {
    const t = useT();
    const rtl = useIsRTL();
    const locale = useLocale();
    const height = chartHeight(usePanes().bar);
    const [width, setWidth] = useState(0);

    const box = { width, height, start: START, end: END, top: TOP, bottom: BOTTOM };
    const points = pairPoints(revenue, cost, box);
    const drawX = (x: number) => (rtl ? width - x : x);
    const path = (key: 'top' | 'under', list = points) =>
        list.map((p) => `${drawX(p.x)},${p[key]}`).join(' L');
    const between = `M${path('top')} L${path('under', [...points].reverse())} Z`;
    const at = selected >= 0 ? selected : points.length - 1;
    const figure = (amount: number) => formatEgp(amount, { showCurrency: false });
    const short = (amount: number) => formatEgp(amount, { compact: true, showCurrency: false });
    const last = points[points.length - 1];
    const [topLabel, underLabel] = labelsApart(last?.top ?? 0, last?.under ?? 0, LABEL_ROOM, height - BOTTOM);
    // The labels sit at the newest point, so they only carry its amounts. The tiles have the rest.
    const onLast = selected === points.length - 1;

    return (
        <View style={styles.card} testID="stats-pair-chart">
            <ChartHead
                title={`${t(METRIC_LABEL.profit)} · ${name}`}
                figure={figure(profit)}
                unit={currencyOf(locale)}
                delta={delta}
                against={against}
            />
            <View
                style={{ height }}
                onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
            >
                {width > 0 && points.length > 0 ? (
                    <Svg width={width} height={height} style={styles.svg}>
                        <Path d={between} fill={color.successOnDark} fillOpacity={0.13} />
                        {points.map((p, i) => (
                            <Line
                                // biome-ignore lint/suspicious/noArrayIndexKey: a point is its position
                                key={i}
                                x1={drawX(p.x)}
                                x2={drawX(p.x)}
                                y1={p.top}
                                y2={p.under}
                                stroke={i === at ? color.inverse : color.onDarkHair}
                                strokeWidth={i === at ? 2 : 1}
                            />
                        ))}
                        <Path d={`M${path('top')}`} fill="none" stroke={color.successOnDark} {...STROKE} />
                        <Path d={`M${path('under')}`} fill="none" stroke={color.dueLight} {...STROKE} />
                        {points.map((p, i) =>
                            (['top', 'under'] as const).map((key) => {
                                const line = key === 'top' ? color.successOnDark : color.dueLight;
                                return (
                                    <Circle
                                        // biome-ignore lint/suspicious/noArrayIndexKey: a point is its position
                                        key={`${key}:${i}`}
                                        cx={drawX(p.x)}
                                        cy={p[key]}
                                        r={i === at ? 6.5 : 3.5}
                                        fill={i === at ? line : color.inkDeep}
                                        stroke={line}
                                        strokeWidth={2}
                                    />
                                );
                            }),
                        )}
                    </Svg>
                ) : null}

                {last
                    ? (['top', 'under'] as const).map((key) => (
                          <View
                              key={key}
                              style={[
                                  styles.end,
                                  {
                                      start: last.x + LABEL_GAP,
                                      top: (key === 'top' ? topLabel : underLabel) - LABEL_LIFT,
                                  },
                              ]}
                              pointerEvents="none"
                          >
                              <Text
                                  variant="footnote"
                                  weight="semibold"
                                  tone={key === 'top' ? 'successOnDark' : 'dueLight'}
                                  numberOfLines={1}
                              >
                                  {t(METRIC_LABEL[key === 'top' ? 'revenue' : 'cost'])}
                              </Text>
                              {onLast ? (
                                  <Text
                                      variant="footnote"
                                      tone={key === 'top' ? 'successOnDark' : 'dueLight'}
                                      numberOfLines={1}
                                  >
                                      {short((key === 'top' ? revenue : cost)[at] ?? 0)}
                                  </Text>
                              ) : null}
                          </View>
                      ))
                    : null}

                {points.map((p, i) => (
                    <Pressable
                        // biome-ignore lint/suspicious/noArrayIndexKey: a point is its position
                        key={i}
                        accessibilityRole="button"
                        accessibilityState={{ selected: i === selected }}
                        accessibilityLabel={`${labels[i] ?? ''}, ${t(METRIC_LABEL.revenue)} ${figure(revenue[i] ?? 0)}, ${t(METRIC_LABEL.cost)} ${figure(cost[i] ?? 0)}`}
                        onPress={() => onSelect(i)}
                        style={[styles.hit, { start: p.x - HIT / 2 }]}
                        testID={`stats-point-${i}`}
                    >
                        <Text
                            variant="caption"
                            weight={i === at ? 'bold' : 'medium'}
                            tone="inverse"
                            style={i === at ? null : styles.dim}
                            numberOfLines={1}
                        >
                            {labels[i]}
                        </Text>
                    </Pressable>
                ))}
            </View>
        </View>
    );
}

const STROKE = { strokeWidth: 2.5, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;

const styles = StyleSheet.create({
    card: {
        gap: space[2],
        paddingTop: space[5],
        paddingHorizontal: space[4],
        paddingBottom: space[3],
        borderRadius: radius.xl4,
        backgroundColor: color.inkDeep,
        experimental_backgroundImage: gradient.glowProfit,
        boxShadow: shadow.hero,
    },
    svg: { position: 'absolute', top: 0, start: 0 },
    end: { position: 'absolute' },
    hit: {
        position: 'absolute',
        top: 0,
        bottom: 0,
        width: HIT,
        alignItems: 'center',
        justifyContent: 'flex-end',
    },
    dim: { opacity: 0.5 },
});
