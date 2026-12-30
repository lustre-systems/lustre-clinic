import { StyleSheet, View } from 'react-native';
import { BesideTabs, usePanes } from '../../../components/ui';
import { useT } from '../../../i18n';
import { color, radius, SIDE_ROOM, shadow, size, space, Text, type TextTone } from '../../../theme';
import type { StatsFigures } from '../data';
import { formatEgp } from '../money';
import { deltaOf, isMoney, METRIC_LABEL, type Metric, metricOf, type Picks } from '../stats';

const NAME = 96;
const NUMBER = 62;
const TOTAL = 68;
const BAR = 14;
/** After a month near zero the change is a number nobody can use. */
const SENSIBLE = 999;

export type StatsTableProps = {
    points: readonly StatsFigures[];
    names: readonly string[];
    /** The short form of each name, for the span a card covers. */
    labels: readonly string[];
    picks: Picks;
    /** The same stretch of the period before the last point, which is still running. */
    soFar?: StatsFigures;
};

type Column = { key: string; label: string; dot?: string; width: number };

/**
 * The chart's numbers as rows, the newest first. A foldable splits them into two
 * cards, so the rows above the tabs keep the full width and both sets of bars
 * keep one scale.
 */
export function StatsTable({ points, names, labels, picks, soFar }: StatsTableProps) {
    const t = useT();
    const { bar } = usePanes();
    const paired = picks.length === 2;
    const metric = picks[0];
    const rows = points
        .map((point, index) => ({
            point,
            name: names[index] ?? '',
            label: labels[index] ?? '',
            before: index === points.length - 1 ? soFar : points[index - 1],
        }))
        .reverse();
    const longest = Math.max(1, ...points.map((point) => lengthOf(point, picks)));

    const columns: Column[] = paired
        ? [
              { key: 'revenue', label: METRIC_LABEL.revenue, width: TOTAL },
              { key: 'cost', label: METRIC_LABEL.cost, dot: color.dueLight, width: NUMBER },
              { key: 'profit', label: METRIC_LABEL.profit, dot: color.success, width: NUMBER },
          ]
        : [
              { key: 'value', label: METRIC_LABEL[metric], width: TOTAL },
              { key: 'change', label: 'Change', width: NUMBER },
          ];

    const split = bar === 'side' && rows.length > 6 ? Math.ceil(rows.length / 2) : 0;
    const spread = (SIDE_ROOM - size.bleed) / columns.length;
    const roomier = columns.map((column) => ({ ...column, width: column.width + spread }));

    const row = (item: (typeof rows)[number], shape: readonly Column[], newest: boolean) => (
        <Row
            key={item.name}
            name={item.name}
            newest={newest}
            bar={<Bar point={item.point} picks={picks} longest={longest} newest={newest} />}
            cells={cellsOf(item.point, item.before, picks)}
            columns={shape}
        />
    );

    const total = (
        <View style={styles.total}>
            <Row
                name={t('Total')}
                cells={paired ? totals(points, ['revenue', 'cost', 'profit']) : totals(points, [metric])}
                columns={columns}
                strong
            />
        </View>
    );

    if (split === 0) {
        return (
            <View style={styles.card} testID="stats-table">
                <Head columns={columns} title="" />
                {rows.map((item, index) => row(item, columns, index === 0))}
                {total}
            </View>
        );
    }

    const span = (from: number, to: number) =>
        t('{from} to {to}', { from: rows[from]?.label ?? '', to: rows[to]?.label ?? '' });
    return (
        <View style={styles.pair} testID="stats-table">
            <View style={styles.card}>
                <Head columns={roomier} title={span(split - 1, 0)} />
                {rows.slice(0, split).map((item, index) => row(item, roomier, index === 0))}
            </View>
            <BesideTabs inset={size.bleed}>
                <View style={styles.card}>
                    <Head columns={columns} title={span(rows.length - 1, split)} />
                    {rows.slice(split).map((item) => row(item, columns, false))}
                    {total}
                </View>
            </BesideTabs>
        </View>
    );
}

type Cell = { text: string; tone?: TextTone; strong?: boolean };

function lengthOf(point: StatsFigures, picks: Picks): number {
    if (picks.length === 1) return Math.max(0, metricOf(point, picks[0]));
    return Math.max(0, point.revenue, point.cost);
}

function show(amount: number, metric: Metric): string {
    return isMoney(metric) ? formatEgp(amount, { showCurrency: false }) : String(amount);
}

function cellsOf(point: StatsFigures, before: StatsFigures | undefined, picks: Picks): Cell[] {
    if (picks.length === 2) {
        return [
            { text: show(point.revenue, 'revenue'), tone: 'ink2' },
            { text: show(point.cost, 'cost'), tone: 'ink2' },
            {
                text: show(point.profit, 'profit'),
                tone: point.profit < 0 ? 'dueText' : 'successText',
                strong: true,
            },
        ];
    }
    const [metric] = picks;
    const value = metricOf(point, metric);
    const change = deltaOf(value, before ? metricOf(before, metric) : undefined, metric);
    const delta = change && change.percent <= SENSIBLE ? change : null;
    return [
        { text: show(value, metric), tone: value < 0 ? 'dueText' : 'ink', strong: true },
        {
            text: delta ? `${delta.flat ? '' : delta.up ? '▲ ' : '▼ '}${delta.percent}%` : '',
            tone: !delta || delta.flat ? 'muted' : delta.good ? 'successText' : 'dueText',
        },
    ];
}

function totals(points: readonly StatsFigures[], metrics: readonly Metric[]): Cell[] {
    return metrics.map((metric) => {
        const sum = points.reduce((all, point) => all + metricOf(point, metric), 0);
        return { text: show(sum, metric), tone: sum < 0 ? 'dueText' : 'ink', strong: true };
    });
}

function Head({ columns, title }: { columns: readonly Column[]; title: string }) {
    const t = useT();
    return (
        <View style={[styles.row, styles.head]}>
            <Text variant="footnote" weight="medium" tone="muted" numberOfLines={1} style={styles.grow}>
                {title}
            </Text>
            {columns.map((column) => (
                <View key={column.key} style={[styles.label, { width: column.width }]}>
                    {column.dot ? <View style={[styles.dot, { backgroundColor: column.dot }]} /> : null}
                    <Text variant="footnote" weight="medium" tone="muted" numberOfLines={1}>
                        {t(column.label)}
                    </Text>
                </View>
            ))}
        </View>
    );
}

function Row({
    name,
    bar,
    cells,
    columns,
    newest = false,
    strong = false,
}: {
    name: string;
    bar?: React.ReactNode;
    cells: readonly Cell[];
    columns: readonly Column[];
    newest?: boolean;
    strong?: boolean;
}) {
    return (
        <View style={[styles.row, newest && styles.newest]}>
            <Text
                variant="callout"
                weight={newest || strong ? 'semibold' : 'medium'}
                numberOfLines={1}
                style={styles.name}
            >
                {name}
            </Text>
            <View style={styles.grow}>{bar}</View>
            {columns.map((column, index) => (
                <Text
                    key={column.key}
                    variant="callout"
                    script="sans"
                    weight={cells[index]?.strong ? 'semibold' : 'regular'}
                    tone={cells[index]?.tone}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    style={[styles.number, { width: column.width }]}
                >
                    {cells[index]?.text ?? ''}
                </Text>
            ))}
        </View>
    );
}

function Bar({
    point,
    picks,
    longest,
    newest,
}: {
    point: StatsFigures;
    picks: Picks;
    longest: number;
    newest: boolean;
}) {
    const width = `${(lengthOf(point, picks) / longest) * 100}%` as const;
    if (picks.length === 1) {
        return <View style={[styles.bar, styles.one, !newest && styles.quiet, { width }]} />;
    }
    return (
        <View style={[styles.bar, { width }]}>
            <View style={[styles.spent, { flex: Math.max(point.cost, 0) }]} />
            <View style={[styles.kept, { flex: Math.max(point.profit, 0) }]} />
        </View>
    );
}

const styles = StyleSheet.create({
    pair: { gap: space[3] },
    card: {
        paddingHorizontal: space[2],
        paddingVertical: space[2],
        borderRadius: radius.xl4,
        backgroundColor: color.surface,
        boxShadow: shadow.detail,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3.5],
        minHeight: 41,
        paddingHorizontal: space[3],
        borderRadius: radius.lg,
    },
    head: { minHeight: 34 },
    newest: { backgroundColor: color.canvas },
    total: { marginTop: space[1], borderTopWidth: 1.5, borderTopColor: color.ink },
    name: { width: NAME },
    grow: { flex: 1, minWidth: 0 },
    number: { textAlign: 'right' },
    label: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: space[1.5] },
    dot: { width: 8, height: 8, borderRadius: radius.full },
    bar: {
        height: BAR,
        flexDirection: 'row',
        gap: 2,
        overflow: 'hidden',
        borderRadius: radius.full,
    },
    one: { backgroundColor: color.success },
    quiet: { opacity: 0.42 },
    spent: { backgroundColor: color.dueLight },
    kept: { backgroundColor: color.success },
});
