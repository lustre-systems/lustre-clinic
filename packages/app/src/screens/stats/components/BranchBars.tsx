import { Pressable, StyleSheet, View } from 'react-native';
import { useLocale, useT } from '../../../i18n';
import { color, radius, space, Text } from '../../../theme';
import type { StatsFigures } from '../data';
import { MoneyValue } from '../MoneyValue';
import { formatEgp } from '../money';
import {
    type BranchLine,
    branchLines,
    branchOrder,
    hasSplit,
    leadingShare,
    METRIC_LABEL,
    type Metric,
    perDayLead,
    versusAverage,
} from '../stats';

const BAR_HEIGHT = 110;
const MIN_SEGMENT = 4;
const BAR_MAX_WIDTH = 40;
const SHADES = [color.ink, color.inkFaint, color.muted, color.line] as const;

export type PointUnit = 'day' | 'week' | 'month' | 'year';

const VERSUS_AVERAGE: Record<PointUnit, { up: string; down: string }> = {
    day: {
        up: '{point}: {percent}% above an average day.',
        down: '{point}: {percent}% below an average day.',
    },
    week: {
        up: '{point}: {percent}% above an average week.',
        down: '{point}: {percent}% below an average week.',
    },
    month: {
        up: '{point}: {percent}% above an average month.',
        down: '{point}: {percent}% below an average month.',
    },
    year: {
        up: '{point}: {percent}% above an average year.',
        down: '{point}: {percent}% below an average year.',
    },
};

export type BranchBarsProps = {
    points: readonly StatsFigures[];
    labels: readonly string[];
    names: readonly string[];
    total: StatsFigures | undefined;
    periodName: string;
    unit: PointUnit;
    back: string | null;
    selected: number;
    metric: Metric;
    onSelect: (index: number) => void;
};

export function BranchBars({
    points,
    labels,
    names,
    total,
    periodName,
    unit,
    back,
    selected,
    metric,
    onSelect,
}: BranchBarsProps) {
    const t = useT();
    const branches = branchOrder(points);
    const shade = (index: number) => SHADES[Math.min(index, SHADES.length - 1)];

    const heights = points.map((point) =>
        branches.map(({ branchId }) =>
            Math.max(0, point.branches.find((row) => row.branchId === branchId)?.profit ?? 0),
        ),
    );
    const tallest = Math.max(1, ...heights.map((stack) => stack.reduce((sum, v) => sum + v, 0)));
    const labelled = selected >= 0 ? selected : points.length - 1;

    const focus = selected >= 0 ? points[selected] : total;
    const locale = useLocale();
    const shareOf = selected >= 0 ? (names[selected] ?? '') : periodName;
    const insight = focus ? insightOf(focus) : null;
    const lines = focus ? branchLines(focus, branches, metric) : [];
    const rank = new Map(branches.map((branch, index) => [branch.branchId, index]));

    function insightOf(point: StatsFigures): string | null {
        const lead = perDayLead(point);
        if (lead) {
            return t('{point}: {best} made {amount} more per working day than {other}.', {
                point: shareOf,
                best: lead.best,
                other: lead.other,
                amount: formatEgp(lead.amount, { locale }),
            });
        }
        const versus = selected >= 0 ? versusAverage(points, selected) : null;
        if (versus) {
            const copy = VERSUS_AVERAGE[unit];
            return t(versus.up ? copy.up : copy.down, { point: shareOf, percent: versus.percent });
        }
        const share = leadingShare(point);
        if (!share) return null;
        return share.alone
            ? t('{point}: only {branch} was open.', { point: shareOf, branch: share.name })
            : t('{point}: {branch} brought {percent}% of the profit.', {
                  point: shareOf,
                  branch: share.name,
                  percent: share.percent,
              });
    }

    return (
        <View style={styles.card} testID="stats-branches">
            <View style={styles.head}>
                <Text variant="body" weight="semibold">
                    {t('Branches')}
                </Text>
                <View style={styles.legend}>
                    {branches.map((branch, index) => (
                        <View key={branch.branchId} style={styles.legendItem}>
                            <View style={[styles.dot, { backgroundColor: shade(index) }]} />
                            <Text variant="footnote" tone="muted" numberOfLines={1}>
                                {branch.name}
                            </Text>
                        </View>
                    ))}
                </View>
            </View>
            <Text variant="footnote" tone="muted" style={styles.subtitle}>
                {t('Profit, stacked by branch')}
            </Text>

            <View style={[styles.bars, { gap: points.length > 6 ? space[1.5] : space[2.5] }]}>
                {points.map((point, i) => {
                    const on = i === selected;
                    const stack = heights[i] ?? [];
                    return (
                        <Pressable
                            // biome-ignore lint/suspicious/noArrayIndexKey: a bar is its position
                            key={i}
                            accessibilityRole="button"
                            accessibilityState={{ selected: on }}
                            accessibilityLabel={`${labels[i] ?? ''}, ${formatEgp(point.profit)}`}
                            onPress={() => onSelect(i)}
                            style={({ pressed }) => [
                                styles.column,
                                selected >= 0 && !on && styles.faded,
                                pressed && styles.pressed,
                            ]}
                            testID={`stats-bar-${i}`}
                        >
                            <Text
                                variant="caption"
                                weight="bold"
                                tone="ink2"
                                numberOfLines={1}
                                style={i === labelled ? styles.total : styles.hidden}
                            >
                                {formatEgp(point.profit, { compact: true, showCurrency: false })}
                            </Text>
                            <View style={styles.stack}>
                                {[...stack.keys()].reverse().map((index) => {
                                    const value = stack[index] ?? 0;
                                    if (value <= 0) return null;
                                    return (
                                        <View
                                            key={branches[index]?.branchId ?? index}
                                            style={[
                                                styles.segment,
                                                {
                                                    height: Math.max(
                                                        MIN_SEGMENT,
                                                        (value / tallest) * BAR_HEIGHT,
                                                    ),
                                                    backgroundColor: shade(index),
                                                },
                                            ]}
                                        />
                                    );
                                })}
                            </View>
                            <Text
                                variant="caption"
                                weight={on ? 'bold' : 'medium'}
                                tone={on ? 'ink' : 'muted'}
                                numberOfLines={1}
                                style={styles.label}
                            >
                                {labels[i]}
                            </Text>
                        </Pressable>
                    );
                })}
            </View>

            {focus ? (
                <View style={styles.rows} testID="stats-branch-rows">
                    <Text variant="footnote" tone="muted">
                        {shareOf}
                    </Text>
                    {lines.map((line) => (
                        <BranchFigures
                            key={line.branchId}
                            line={line}
                            shade={shade(rank.get(line.branchId) ?? branches.length) ?? color.line}
                        />
                    ))}
                    {focus.clinicWideExpenses > 0 ? (
                        <View style={styles.row} testID="stats-branch-clinic-wide">
                            <View style={styles.rowHead}>
                                <View style={[styles.dot, styles.hollow]} />
                                <Text
                                    variant="subhead"
                                    weight="semibold"
                                    style={styles.rowName}
                                    numberOfLines={1}
                                >
                                    {t('Clinic-wide')}
                                </Text>
                                <MoneyValue
                                    amount={-focus.clinicWideExpenses}
                                    variant="subhead"
                                    currencyVariant="caption"
                                    weight="semibold"
                                    tone="dueText"
                                />
                            </View>
                            <Text variant="footnote" tone="muted" style={styles.rowDetail}>
                                {t('Expenses not tagged to a branch. Not split.')}
                            </Text>
                        </View>
                    ) : null}
                </View>
            ) : null}

            <View style={styles.note}>
                {insight ? (
                    <Text variant="subhead" tone="ink2">
                        {insight}
                    </Text>
                ) : null}
                {back ? (
                    <Text variant="footnote" tone="muted">
                        {t('Tap the bar again to go back to {period}.', { period: back })}
                    </Text>
                ) : hasSplit(points) ? (
                    <Text variant="footnote" tone="muted">
                        {t('Tap a bar to see its split.')}
                    </Text>
                ) : null}
            </View>
        </View>
    );
}

function BranchFigures({ line, shade }: { line: BranchLine; shade: string }) {
    const t = useT();
    const locale = useLocale();
    const money = (amount: number) =>
        `${amount < 0 ? '\u200E' : ''}${formatEgp(amount, { locale, compact: true })}`;
    const parts = (['profit', 'revenue', 'cost'] as const)
        .filter((metric) => metric !== line.lead)
        .map((metric) => `${t(METRIC_LABEL[metric])} ${money(line[metric])}`);
    parts.push(
        t(line.workingDays === 1 ? '{count} working day' : '{count} working days', {
            count: line.workingDays,
        }),
    );
    if (line.perDay !== null)
        parts.push(t('{amount} profit per working day', { amount: money(line.perDay) }));

    return (
        <View style={styles.row} testID={`stats-branch-row-${line.branchId}`}>
            <View style={styles.rowHead}>
                <View style={[styles.dot, { backgroundColor: shade }]} />
                <Text variant="subhead" weight="semibold" style={styles.rowName} numberOfLines={1}>
                    {line.name}
                </Text>
                <Text variant="caption" tone="muted">
                    {t(METRIC_LABEL[line.lead])}
                </Text>
                <MoneyValue
                    amount={line[line.lead]}
                    variant="subhead"
                    currencyVariant="caption"
                    weight="bold"
                    tone={line.lead === 'profit' && line.profit < 0 ? 'dueText' : 'ink'}
                />
            </View>
            <Text variant="footnote" tone="muted" style={styles.rowDetail}>
                {parts.join(' · ')}
            </Text>
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        gap: space[3.5],
        padding: space[4.5],
        borderRadius: radius.xl3,
        borderWidth: 1,
        borderColor: color.line,
        backgroundColor: color.surface,
    },
    head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] },
    legend: { flexDirection: 'row', flexShrink: 1, gap: space[3] },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: space[1], flexShrink: 1 },
    dot: { width: 8, height: 8, borderRadius: radius.full },
    subtitle: { marginTop: -space[2.5] },
    bars: { flexDirection: 'row', alignItems: 'flex-end', height: BAR_HEIGHT + 54 },
    column: { flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center', gap: space[1.5] },
    faded: { opacity: 0.35 },
    pressed: { transform: [{ scale: 0.94 }] },
    total: { alignSelf: 'stretch', textAlign: 'center' },
    hidden: { alignSelf: 'stretch', textAlign: 'center', opacity: 0 },
    stack: { alignSelf: 'stretch', alignItems: 'center', gap: 2, paddingHorizontal: 3 },
    segment: { width: '100%', maxWidth: BAR_MAX_WIDTH, borderRadius: 6 },
    label: { alignSelf: 'stretch', textAlign: 'center' },
    rows: { gap: space[2.5] },
    row: { gap: space[0.5] },
    rowHead: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
    rowName: { flex: 1, minWidth: 0 },
    rowDetail: { paddingStart: space[4] },
    hollow: { borderWidth: 1.5, borderColor: color.muted, backgroundColor: color.transparent },
    note: {
        gap: space[1],
        paddingVertical: space[3],
        paddingHorizontal: space[3.5],
        borderRadius: radius.lg,
        backgroundColor: color.surface2,
    },
});
