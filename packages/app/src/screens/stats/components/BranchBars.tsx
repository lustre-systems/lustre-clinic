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
    leadOf,
    METRIC_LABEL,
    type Metric,
} from '../stats';

const STRIP_HEIGHT = 28;
const TOTAL_HEIGHT = 56;
const LOSS_HEIGHT = 8;
const MIN_BAR = 3;
const BAR_MAX_WIDTH = 24;
const SHADES = [color.accent, color.muted, color.inkFaint, color.line] as const;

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
    const shade = (index: number) => SHADES[Math.min(index, SHADES.length - 1)] ?? color.line;

    const strips = branches.map(({ branchId }) =>
        points.map((point) => point.branches.find((row) => row.branchId === branchId)?.[lead] ?? null),
    );
    const totals = points.map((point) => point[lead]);
    const branchMax = Math.max(1, ...strips.flat().map((value) => value ?? 0));
    const totalMax = Math.max(1, ...totals);
    const scale = Math.min(STRIP_HEIGHT / branchMax, TOTAL_HEIGHT / totalMax);
    const stripHeight = Math.max(MIN_BAR, Math.ceil(branchMax * scale));
    const totalHeight = Math.max(MIN_BAR, Math.ceil(totalMax * scale));
    const gap = points.length > 6 ? space[1.5] : space[2.5];

    const focus = selected >= 0 ? points[selected] : total;
    const shareOf = selected >= 0 ? (names[selected] ?? '') : periodName;
    const lines = new Map(
        (focus ? branchLines(focus, branches, metric) : []).map((line) => [line.branchId, line]),
    );
    const clinicWide = focus && lead !== 'revenue' ? focus.clinicWideExpenses : 0;

    const strip = { selected, gap, scale, onSelect };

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

            <View style={styles.rows} testID="stats-branch-rows">
                <Text variant="footnote" tone="muted">
                    {shareOf}
                </Text>

                {branches.map((branch, index) => (
                    <View
                        key={branch.branchId}
                        style={[styles.row, styles.divided]}
                        testID={`stats-branch-row-${branch.branchId}`}
                    >
                        <BranchHead
                            name={branch.name}
                            line={lines.get(branch.branchId)}
                            shade={shade(index)}
                        />
                        <Strip
                            {...strip}
                            values={strips[index] ?? []}
                            height={stripHeight}
                            shade={shade(index)}
                        />
                    </View>
                ))}

                {clinicWide > 0 ? (
                    <ClinicWideRow amount={lead === 'profit' ? -clinicWide : clinicWide} />
                ) : null}

                <View style={[styles.row, styles.total]} testID="stats-branch-total">
                    <View style={styles.rowHead}>
                        <Text variant="callout" weight="semibold" style={styles.rowName}>
                            {t('Total')}
                        </Text>
                        {focus ? (
                            <MoneyValue
                                amount={focus[lead]}
                                variant="headline"
                                currencyVariant="caption"
                                weight="semibold"
                                tone={focus[lead] < 0 ? 'dueText' : 'ink'}
                            />
                        ) : null}
                    </View>
                    <Strip
                        {...strip}
                        values={totals}
                        height={totalHeight}
                        shade={color.ink}
                        labels={labels}
                    />
                </View>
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

function BranchHead({ name, line, shade }: { name: string; line: BranchLine | undefined; shade: string }) {
    const t = useT();
    const locale = useLocale();
    const days = line
        ? t(line.workingDays === 1 ? '{count} working day' : '{count} working days', {
              count: line.workingDays,
          })
        : t('Closed');
    const detail =
        line?.perDay != null
            ? `${days} · ${t('{amount} profit a day', {
                  amount: `${line.perDay < 0 ? '\u200E' : ''}${formatEgp(line.perDay, { locale, showCurrency: false })}`,
              })}`
            : days;

    return (
        <View style={styles.rowHead}>
            <View style={[styles.dot, { backgroundColor: shade }]} />
            <View style={styles.rowName}>
                <Text variant="subhead" weight="semibold" numberOfLines={1}>
                    {name}
                </Text>
                <Text variant="footnote" tone="muted" numberOfLines={1}>
                    {detail}
                </Text>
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
        <View style={[styles.row, styles.divided]} testID="stats-branch-clinic-wide">
            <View style={styles.rowHead}>
                <View style={[styles.dot, styles.hollow]} />
                <View style={styles.rowName}>
                    <Text variant="subhead" weight="medium" tone="ink2" numberOfLines={1}>
                        {t('Clinic-wide')}
                    </Text>
                    <Text variant="footnote" tone="muted">
                        {t('Expenses not tagged to a branch. Not split.')}
                    </Text>
                </View>
                <MoneyValue
                    amount={amount}
                    variant="subhead"
                    weight="medium"
                    tone="ink2"
                    showCurrency={false}
                />
            </View>
        </View>
    );
}

type StripProps = {
    values: readonly (number | null)[];
    height: number;
    shade: string;
    scale: number;
    gap: number;
    selected: number;
    onSelect: (index: number) => void;
    labels?: readonly string[];
};

function Strip({ values, height, shade, scale, gap, selected, onSelect, labels }: StripProps) {
    const loss = values.some((value) => (value ?? 0) < 0);
    return (
        <View style={[styles.strip, { gap }]}>
            {values.map((value, i) => {
                const on = i === selected;
                return (
                    <Pressable
                        // biome-ignore lint/suspicious/noArrayIndexKey: a bar is its position
                        key={i}
                        accessible={labels !== undefined}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                        accessibilityLabel={
                            labels ? `${labels[i] ?? ''}, ${formatEgp(value ?? 0)}` : undefined
                        }
                        onPress={() => onSelect(i)}
                        style={({ pressed }) => [
                            styles.column,
                            selected >= 0 && !on && styles.faded,
                            pressed && styles.pressed,
                        ]}
                        testID={labels ? `stats-bar-${i}` : undefined}
                    >
                        <Bar amount={value ?? 0} height={height} shade={shade} scale={scale} loss={loss} />
                        {labels ? (
                            <Text
                                variant="caption"
                                weight={on ? 'bold' : 'medium'}
                                tone={on ? 'ink' : 'muted'}
                                numberOfLines={1}
                                style={styles.label}
                            >
                                {labels[i]}
                            </Text>
                        ) : null}
                    </Pressable>
                );
            })}
        </View>
    );
}

function Bar({
    amount,
    height,
    shade,
    scale,
    loss,
}: {
    amount: number;
    height: number;
    shade: string;
    scale: number;
    loss: boolean;
}) {
    const size = (cap: number) => Math.min(cap, Math.max(MIN_BAR, Math.abs(amount) * scale));
    return (
        <View style={styles.bars}>
            <View style={[styles.gain, { height }]}>
                <View
                    style={
                        amount > 0
                            ? [styles.bar, { height: size(height), backgroundColor: shade }]
                            : styles.stub
                    }
                />
            </View>
            {loss ? (
                <View style={styles.lossRoom}>
                    {amount < 0 ? <View style={[styles.loss, { height: size(LOSS_HEIGHT) }]} /> : null}
                </View>
            ) : null}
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
    rows: { gap: space[2.5] },
    row: { gap: space[2] },
    divided: { paddingBottom: space[2.5], borderBottomWidth: 1, borderBottomColor: color.hair },
    total: { paddingTop: space[3], borderTopWidth: 1.5, borderTopColor: color.ink },
    rowHead: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
    rowName: { flex: 1, minWidth: 0 },
    dot: { width: 8, height: 8, borderRadius: radius.full },
    hollow: { borderWidth: 1.5, borderColor: color.muted, backgroundColor: color.transparent },
    strip: { flexDirection: 'row' },
    column: { flex: 1, alignItems: 'center', gap: space[1] },
    faded: { opacity: 0.35 },
    pressed: { transform: [{ scale: 0.94 }] },
    gain: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'flex-end' },
    bar: { width: '100%', maxWidth: BAR_MAX_WIDTH, borderRadius: 4 },
    stub: { width: '100%', maxWidth: BAR_MAX_WIDTH, height: 2, borderRadius: 1, backgroundColor: color.line },
    bars: { alignSelf: 'stretch' },
    lossRoom: { alignSelf: 'stretch', alignItems: 'center', height: LOSS_HEIGHT },
    loss: { width: '100%', maxWidth: BAR_MAX_WIDTH, borderRadius: 2, backgroundColor: color.due },
    label: { alignSelf: 'stretch', textAlign: 'center' },
});
