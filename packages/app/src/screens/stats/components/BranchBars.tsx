import { Pressable, StyleSheet, View } from 'react-native';
import { usePanes } from '../../../components/ui';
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
    leadOf,
    ledgerRoster,
    METRIC_LABEL,
    type Metric,
    scaleTicks,
} from '../stats';

const PLOT_HEIGHT = 120;
const VALUE_ROOM = 18;
const MIN_BAR = 3;
const GROUP_SHARE = '78%';
const TICK_WIDTH = 34;
const SHADES = [color.ink, color.accent, color.muted, color.inkFaint] as const;

export type BranchBarsProps = {
    points: readonly StatsFigures[];
    labels: readonly string[];
    names: readonly string[];
    total: StatsFigures | undefined;
    periodName: string;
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
    back,
    selected,
    metric,
    onSelect,
}: BranchBarsProps) {
    const t = useT();
    const lead = leadOf(metric);
    const branches = branchOrder(points);
    const shade = (index: number) => SHADES[Math.min(index, SHADES.length - 1)] ?? color.inkFaint;

    const focus = selected >= 0 ? points[selected] : total;
    const shareOf = selected >= 0 ? (names[selected] ?? '') : periodName;
    const roster = ledgerRoster(branches, focus?.branches ?? []);
    const lines = new Map(
        (focus ? branchLines(focus, roster, metric) : []).map((line) => [line.branchId, line]),
    );
    const clinicWide = focus && lead !== 'revenue' ? focus.clinicWideExpenses : 0;

    return (
        <View style={styles.card} testID="stats-branches">
            <View style={styles.head}>
                <Text variant="body" weight="semibold">
                    {t('Branches')}
                </Text>
                <Text variant="caption" tone="muted">
                    {t(METRIC_LABEL[lead])}
                </Text>
            </View>

            <GroupedBars
                points={points}
                labels={labels}
                branchIds={branches.map((branch) => branch.branchId)}
                lead={lead}
                selected={selected}
                shade={shade}
                onSelect={onSelect}
            />

            <View style={styles.rows} testID="stats-branch-rows">
                <Text variant="footnote" tone="muted">
                    {shareOf}
                </Text>
                {roster.map((branch, index) => (
                    <BranchRow
                        key={branch.branchId}
                        branchId={branch.branchId}
                        name={branch.name}
                        line={lines.get(branch.branchId)}
                        shade={shade(index)}
                    />
                ))}
                {clinicWide > 0 ? (
                    <ClinicWideRow amount={lead === 'profit' ? -clinicWide : clinicWide} />
                ) : null}
                {focus ? (
                    <View style={[styles.rowHead, styles.total]} testID="stats-branch-total">
                        <Text variant="callout" weight="semibold" style={styles.rowName}>
                            {t('Total')}
                        </Text>
                        <MoneyValue
                            amount={focus[lead]}
                            variant="headline"
                            currencyVariant="caption"
                            weight="semibold"
                            tone={focus[lead] < 0 ? 'dueText' : 'ink'}
                        />
                    </View>
                ) : null}
            </View>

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
    );
}

type GroupedBarsProps = {
    points: readonly StatsFigures[];
    labels: readonly string[];
    branchIds: readonly string[];
    lead: BranchLine['lead'];
    selected: number;
    shade: (index: number) => string;
    onSelect: (index: number) => void;
};

function GroupedBars({ points, labels, branchIds, lead, selected, shade, onSelect }: GroupedBarsProps) {
    const locale = useLocale();
    const groups = points.map((point) =>
        branchIds.map((id) => point.branches.find((row) => row.branchId === id)?.[lead] ?? 0),
    );
    const shared = points.map((point) => (lead === 'profit' ? point.clinicWideExpenses : 0));
    const lossOf = (group: readonly number[]) => Math.max(0, ...group.map((value) => -value));

    const ticks = scaleTicks(Math.max(0, ...groups.flat()));
    const top = ticks[ticks.length - 1] ?? 1;
    const bottom = Math.max(0, ...groups.map((group, i) => lossOf(group) + (shared[i] ?? 0)));
    const scale = PLOT_HEIGHT / (top + bottom);
    const above = top * scale;
    const below = bottom * scale;
    const size = (amount: number) => Math.max(MIN_BAR, amount * scale);
    const labelled = selected >= 0 ? selected : points.length - 1;
    const gap = branchIds.length > 3 ? 1 : 2;
    const tickY = (tick: number) => VALUE_ROOM + above - tick * scale;

    return (
        <View style={styles.chart}>
            <View style={styles.plot}>
                {ticks.map((tick) => (
                    <View key={tick} style={[styles.grid, { top: tickY(tick) }]} />
                ))}
                <View style={[styles.baseline, { top: VALUE_ROOM + above }]} />
                <View style={styles.columns}>
                    {groups.map((group, i) => {
                        const on = i === selected;
                        const point = points[i];
                        const loss = lossOf(group);
                        return (
                            <Pressable
                                // biome-ignore lint/suspicious/noArrayIndexKey: a group is its position
                                key={i}
                                accessibilityRole="button"
                                accessibilityState={{ selected: on }}
                                accessibilityLabel={`${labels[i] ?? ''}, ${formatEgp(point?.[lead] ?? 0)}`}
                                onPress={() => onSelect(i)}
                                style={({ pressed }) => [
                                    styles.column,
                                    selected >= 0 && !on && styles.faded,
                                    pressed && styles.pressed,
                                ]}
                                testID={`stats-bar-${i}`}
                            >
                                <View style={styles.bars}>
                                    <View style={[styles.above, { height: VALUE_ROOM + above }]}>
                                        {i === labelled && point ? (
                                            <Text
                                                variant="caption"
                                                weight="bold"
                                                tone="ink2"
                                                numberOfLines={1}
                                                style={styles.value}
                                            >
                                                {formatEgp(point[lead], {
                                                    locale,
                                                    compact: true,
                                                    showCurrency: false,
                                                })}
                                            </Text>
                                        ) : null}
                                        <View style={[styles.group, { gap }]}>
                                            {group.map((value, b) => (
                                                <View
                                                    key={branchIds[b]}
                                                    style={[
                                                        styles.bar,
                                                        value > 0 && {
                                                            height: size(value),
                                                            backgroundColor: shade(b),
                                                        },
                                                    ]}
                                                />
                                            ))}
                                        </View>
                                    </View>
                                    {below > 0 ? (
                                        <View style={[styles.below, { height: below }]}>
                                            {loss > 0 ? (
                                                <View style={[styles.group, styles.hanging, { gap }]}>
                                                    {group.map((value, b) => (
                                                        <View
                                                            key={branchIds[b]}
                                                            style={[
                                                                styles.bar,
                                                                value < 0 && styles.loss,
                                                                value < 0 && { height: size(-value) },
                                                            ]}
                                                        />
                                                    ))}
                                                </View>
                                            ) : null}
                                            {(shared[i] ?? 0) > 0 ? (
                                                <View
                                                    style={[styles.shared, { height: size(shared[i] ?? 0) }]}
                                                />
                                            ) : null}
                                        </View>
                                    ) : null}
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
            </View>
            <View style={styles.ticks}>
                {ticks.map((tick) => (
                    <Text
                        key={tick}
                        variant="caption"
                        tone="muted"
                        numberOfLines={1}
                        style={[styles.tick, { top: tickY(tick) - 8 }]}
                    >
                        {formatEgp(tick, { locale, compact: true, showCurrency: false })}
                    </Text>
                ))}
            </View>
        </View>
    );
}

function BranchRow({
    branchId,
    name,
    line,
    shade,
}: {
    branchId: string;
    name: string;
    line: BranchLine | undefined;
    shade: string;
}) {
    const t = useT();
    const locale = useLocale();
    const { wide } = usePanes();
    const days = line
        ? t(line.workingDays === 1 ? '{count} working day' : '{count} working days', {
              count: line.workingDays,
          })
        : t('Closed');
    const detail =
        line?.perDay != null
            ? `${days} · ${t('{amount} profit a day', {
                  amount: `${line.perDay < 0 ? '‎' : ''}${formatEgp(line.perDay, { locale, showCurrency: false })}`,
              })}`
            : days;

    return (
        <View style={styles.rowHead} testID={`stats-branch-row-${branchId}`}>
            <View style={[styles.dot, { backgroundColor: shade }]} />
            <View style={styles.rowName}>
                <Text variant="subhead" weight="semibold" numberOfLines={1}>
                    {name}
                </Text>
                {wide ? null : (
                    <Text variant="footnote" tone="muted" numberOfLines={1}>
                        {detail}
                    </Text>
                )}
            </View>
            {line ? (
                <MoneyValue
                    amount={line[line.lead]}
                    variant="subhead"
                    weight="semibold"
                    showCurrency={false}
                    tone={line[line.lead] < 0 ? 'dueText' : 'ink'}
                />
            ) : (
                <Text variant="subhead" tone="muted">
                    –
                </Text>
            )}
        </View>
    );
}

function ClinicWideRow({ amount }: { amount: number }) {
    const t = useT();
    return (
        <View style={styles.rowHead} testID="stats-branch-clinic-wide">
            <View style={[styles.dot, styles.sharedDot]} />
            <View style={styles.rowName}>
                <Text variant="subhead" weight="medium" tone="ink2" numberOfLines={1}>
                    {t('Clinic-wide')}
                </Text>
                <Text variant="footnote" tone="muted">
                    {t('Expenses not tagged to a branch. Not split.')}
                </Text>
            </View>
            <MoneyValue amount={amount} variant="subhead" weight="medium" tone="ink2" showCurrency={false} />
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        flexGrow: 1,
        gap: space[3.5],
        padding: space[4.5],
        borderRadius: radius.xl3,
        borderWidth: 1,
        borderColor: color.line,
        backgroundColor: color.surface,
    },
    head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] },

    chart: { flexDirection: 'row' },
    plot: { flex: 1 },
    grid: { position: 'absolute', start: 0, end: 0, height: 1, backgroundColor: color.hair },
    baseline: { position: 'absolute', start: 0, end: 0, height: 1, backgroundColor: color.line },
    columns: { flexDirection: 'row' },
    column: { flex: 1, alignItems: 'center', gap: space[1.5] },
    faded: { opacity: 0.35 },
    pressed: { transform: [{ scale: 0.94 }] },
    bars: { alignSelf: 'stretch' },
    above: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'flex-end' },
    value: { width: 64, textAlign: 'center', marginBottom: space[1] },
    group: { width: GROUP_SHARE, flexDirection: 'row', alignItems: 'flex-end' },
    hanging: { alignItems: 'flex-start' },
    bar: { flex: 1, height: 0, borderTopStartRadius: 2, borderTopEndRadius: 2 },
    loss: {
        backgroundColor: color.due,
        borderTopStartRadius: 0,
        borderTopEndRadius: 0,
        borderBottomStartRadius: 2,
        borderBottomEndRadius: 2,
    },
    below: { alignSelf: 'stretch', alignItems: 'center', paddingTop: 1 },
    shared: {
        width: GROUP_SHARE,
        borderWidth: 1,
        borderTopWidth: 0,
        borderColor: color.due,
        borderBottomStartRadius: 2,
        borderBottomEndRadius: 2,
        backgroundColor: color.dueSoft,
    },
    label: { alignSelf: 'stretch', textAlign: 'center' },
    ticks: { width: TICK_WIDTH },
    tick: { position: 'absolute', end: 0 },

    rows: { gap: space[3] },
    total: { paddingTop: space[3], borderTopWidth: 1.5, borderTopColor: color.ink },
    rowHead: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
    rowName: { flex: 1, minWidth: 0 },
    dot: { width: 8, height: 8, borderRadius: radius.full },
    sharedDot: { borderWidth: 1, borderColor: color.due, backgroundColor: color.dueSoft },
});
