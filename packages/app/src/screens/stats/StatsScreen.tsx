// biome-ignore lint/style/noRestrictedImports: two of them, both external — the imperative `scrollTo` when the tab is re-tapped, and the `AppState` subscription and timer that re-read the clock
import { memo, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, ScrollView, StyleSheet, View } from 'react-native';
import { serverNow } from '../../api/serverClock';
import { BesideTabs, PushView, ScreenHeader, usePanes, usePullToRefresh } from '../../components/ui';
import { StatusToast, useToast } from '../../feedback';
import { useLocale, useT } from '../../i18n';
import { isOpen, rendered, useRouteStack } from '../../navigation';
import { color, size, space } from '../../theme';
import { minutesOfDay, todayKey } from '../day/time';
import { BranchBars } from './components/BranchBars';
import { CostCard } from './components/CostCard';
import { LoadState, SkeletonCard, SkeletonHeroCard } from './components/LoadState';
import { MetricTiles } from './components/MetricTiles';
import { OwedCard } from './components/OwedCard';
import { PairChart } from './components/PairChart';
import { PeriodTabs } from './components/PeriodTabs';
import { StatsChart } from './components/StatsChart';
import { StatsTable } from './components/StatsTable';
import { TakingsCard } from './components/TakingsCard';
import { type StatsView, ViewSwitch } from './components/ViewSwitch';
import { type StatsFigures, useOutstanding, useStatsOverview, useStatsTrend, useTakings } from './data';
import { type Expense, ExpenseEditor, ExpenseList } from './ExpensesScreen';
import { countsExpenses, monthOf } from './expenses';
import { PERIOD_LABEL, type Period, periodRange } from './money';
import {
    branchOrder,
    comparisonRange,
    deltaOf,
    emptyLead,
    METRICS,
    type Metric,
    metricOf,
    type Picks,
    shownTakings,
    tapTile,
    trendSlots,
    WIDE_MONTHS,
} from './stats';

type ExpenseRoute = { kind: 'list' } | { kind: 'edit'; expense: Expense | null };

type StatsScreenProps = {
    goHome?: number;
    onScreen?: boolean;
    onOpenRecord?: (patientId: string) => void;
};

function StatsScreenView({ goHome = 0, onScreen = true, onOpenRecord }: StatsScreenProps) {
    const t = useT();
    const locale = useLocale();
    const { wide, bar, roomy, foot } = usePanes();
    const [period, setPeriod] = useState<Period>('month');
    const [pickedFrom, setPickedFrom] = useState<string | null>(null);
    const [picks, setPicks] = useState<Picks>(['profit']);
    const metric = picks.at(-1) ?? 'profit';
    const [chosenView, setView] = useState<StatsView>('chart');
    const view = wide ? chosenView : 'chart';
    const months = roomy || view === 'table' ? WIDE_MONTHS : undefined;
    const [{ today, minute }, rereadNow] = useNow();

    const allTime = period === 'all';
    const withExpenses = countsExpenses(period);
    const slots = useMemo(
        () => trendSlots(allTime ? 'year' : period, today, locale, months),
        [allTime, period, today, locale, months],
    );
    const trend = useStatsTrend(
        slots.map((slot) => slot.range),
        withExpenses,
    );
    const whole = useMemo(() => periodRange(period, today), [period, today]);
    const overview = useStatsOverview(whole, { enabled: allTime, withExpenses });
    const before = useMemo(
        () => comparisonRange(period, today, minute, locale),
        [period, today, minute, locale],
    );
    const comparison = useStatsOverview(before?.range ?? whole, { enabled: before !== null, withExpenses });
    const expenseStack = useRouteStack<ExpenseRoute>();
    const [expenseMonth, setExpenseMonth] = useState(monthOf(today));
    const { toast, showToast, hideToast } = useToast();

    const trims = period === 'year' || allTime;
    const lead = trims && trend.data ? emptyLead(trend.data) : 0;
    const points = trend.data?.slice(lead) ?? [];
    const shown = slots.slice(lead);
    const labels = shown.map((slot) => slot.axis);

    const last = points.length - 1;
    const latest = allTime ? -1 : last;
    const picked = shown.findIndex((slot) => slot.range.from === pickedFrom);
    const selected = picked >= 0 && picked <= last ? picked : latest;
    const focus = selected >= 0 ? points[selected] : undefined;
    const current: StatsFigures | undefined = allTime && selected < 0 ? overview.data : focus;
    const name = selected >= 0 ? (shown[selected]?.name ?? '') : t(PERIOD_LABEL[period]);
    const defaultName = allTime ? t(PERIOD_LABEL[period]) : (shown[last]?.name ?? '');

    const owed = useOutstanding({ enabled: wide });
    const takings = useTakings(selected >= 0 ? (shown[selected]?.range ?? whole) : whole);

    function pickPeriod(next: Period) {
        setPeriod(next);
        setPickedFrom(null);
    }

    function selectPoint(index: number) {
        setPickedFrom(index === selected ? null : (shown[index]?.range.from ?? null));
    }

    function openExpenses(route: ExpenseRoute) {
        const range = period === 'month' && selected >= 0 ? shown[selected]?.range : undefined;
        setExpenseMonth(monthOf(range?.from ?? today));
        expenseStack.push(route);
    }

    const scroller = useRef<ScrollView>(null);
    const home = useRef(goHome);
    const writing = useRef(false);
    useEffect(() => {
        if (home.current === goHome) return;
        home.current = goHome;
        if (!writing.current) expenseStack.popToRoot();
        scroller.current?.scrollTo({ y: 0, animated: true });
    }, [goHome, expenseStack.popToRoot]);

    const pull = usePullToRefresh(() => {
        rereadNow();
        trend.refetch();
        if (allTime) overview.refetch();
        if (before) comparison.refetch();
        takings.refetch();
        if (wide) owed.refetch();
    }, trend.isLoading || takings.isLoading);

    const figures = current
        ? (Object.fromEntries(METRICS.map((key) => [key, metricOf(current, key)])) as Record<Metric, number>)
        : null;
    const branchesShown =
        branchOrder(points).length > 0 ||
        (current?.branches.length ?? 0) > 0 ||
        (current?.clinicWideExpenses ?? 0) > 0;
    const headLoading = trend.isLoading || (allTime && overview.isLoading);
    const headError = trend.error ?? (allTime ? overview.error : null);
    const retryHead = () => {
        trend.refetch();
        if (allTime) overview.refetch();
    };
    const onLatest = selected === last && !allTime;
    const previous = onLatest ? comparison.data : selected > 0 ? points[selected - 1] : undefined;
    const against = onLatest ? (before?.label ?? null) : selected > 0 ? (labels[selected - 1] ?? null) : null;
    const backHint = selected !== latest;

    const deltaFor = (key: Metric) =>
        previous && figures ? deltaOf(figures[key], metricOf(previous, key), key) : null;
    const series = (key: Metric) => points.map((point) => metricOf(point, key));
    const chart =
        figures === null ? null : wide && picks.length === 2 ? (
            <PairChart
                name={name}
                profit={figures.profit}
                delta={deltaFor('profit')}
                against={against}
                revenue={series('revenue')}
                cost={series('cost')}
                labels={labels}
                selected={selected}
                onSelect={selectPoint}
            />
        ) : (
            <StatsChart
                metric={metric}
                value={figures[metric]}
                name={name}
                back={backHint ? defaultName : null}
                delta={deltaFor(metric)}
                against={against}
                values={series(metric)}
                labels={labels}
                selected={selected}
                onSelect={selectPoint}
                onScreen={onScreen}
            />
        );
    const tiles = figures ? (
        <MetricTiles
            figures={figures}
            on={wide ? picks : [metric]}
            onSelect={(key) => setPicks((current) => (wide ? tapTile(current, key) : [key]))}
            row={wide}
        />
    ) : null;
    const costCard = current ? (
        <CostCard
            figures={current}
            pointName={name}
            onAdd={() => openExpenses({ kind: 'edit', expense: null })}
            onOpen={() => openExpenses({ kind: 'list' })}
        />
    ) : null;
    const branchCard = branchesShown ? (
        <BranchBars
            points={points}
            labels={labels}
            names={shown.map((slot) => slot.name)}
            total={overview.data}
            periodName={t(PERIOD_LABEL[period])}
            back={backHint ? defaultName : null}
            selected={selected}
            metric={wide && picks.length === 2 ? 'profit' : metric}
            onSelect={selectPoint}
        />
    ) : null;
    const takingsCard = (
        <LoadState
            isLoading={takings.isLoading}
            error={takings.error}
            onRetry={takings.refetch}
            skeleton={<SkeletonCard height={220} />}
        >
            {takings.data ? (
                <TakingsCard
                    takings={shownTakings(takings.data)}
                    label={t('Collected · {period}', {
                        period: name,
                    })}
                />
            ) : null}
        </LoadState>
    );
    const owedCard = (
        <LoadState
            isLoading={owed.isLoading}
            error={owed.error}
            onRetry={owed.refetch}
            skeleton={<SkeletonCard height={220} />}
        >
            {owed.data ? <OwedCard report={owed.data} onOpenRecord={onOpenRecord} /> : null}
        </LoadState>
    );

    return (
        <View style={styles.screen}>
            <ScrollView
                ref={scroller}
                style={styles.screen}
                contentContainerStyle={styles.content}
                refreshControl={pull.refreshControl}
                {...pull.scrollProps}
                testID="stats-screen"
            >
                {wide ? (
                    <View style={bar === 'bottom' ? styles.topRow : undefined}>
                        <View style={styles.titleRow}>
                            <ScreenHeader
                                title="Stats"
                                trailing={
                                    bar === 'side' ? <ViewSwitch value={view} onChange={setView} /> : null
                                }
                            />
                        </View>
                        <View style={bar === 'bottom' ? styles.periods : undefined}>
                            <PeriodTabs value={period} onChange={pickPeriod} />
                        </View>
                        {bar === 'bottom' ? <ViewSwitch value={view} onChange={setView} /> : null}
                    </View>
                ) : (
                    <>
                        <ScreenHeader title="Stats" />
                        <PeriodTabs value={period} onChange={pickPeriod} />
                    </>
                )}

                <View style={[styles.body, { paddingBottom: foot }]}>
                    <LoadState
                        isLoading={headLoading}
                        error={headError}
                        onRetry={retryHead}
                        skeleton={
                            <>
                                <SkeletonHeroCard height={220} />
                                <SkeletonCard height={260} />
                            </>
                        }
                    >
                        {current && figures && view === 'table' ? (
                            <StatsTable
                                points={points}
                                names={shown.map((slot) => slot.name)}
                                labels={labels}
                                picks={picks}
                                soFar={before ? comparison.data : undefined}
                            />
                        ) : current && figures && wide ? (
                            <>
                                {chart}
                                <BesideTabs inset={size.bleed}>
                                    {tiles}
                                    <Columns
                                        count={roomy ? 4 : 2}
                                        cards={[branchCard, costCard, takingsCard, owedCard]}
                                    />
                                </BesideTabs>
                            </>
                        ) : current && figures ? (
                            <>
                                {chart}
                                {tiles}

                                {costCard}
                                {branchCard}
                            </>
                        ) : null}
                    </LoadState>

                    {wide ? null : takingsCard}
                </View>
            </ScrollView>

            {rendered(expenseStack.stack).map(({ id, route }, index) => (
                <PushView
                    key={id}
                    visible={isOpen(expenseStack.stack, index)}
                    onClosed={expenseStack.settled}
                >
                    {route.kind === 'list' ? (
                        <ExpenseList
                            month={expenseMonth}
                            onMonth={setExpenseMonth}
                            onBack={expenseStack.pop}
                            onEdit={(expense) => expenseStack.push({ kind: 'edit', expense })}
                        />
                    ) : (
                        <ExpenseEditor
                            expense={route.expense}
                            month={expenseMonth}
                            onClose={expenseStack.pop}
                            onWriting={(on) => {
                                writing.current = on;
                            }}
                            onSaved={() => {
                                expenseStack.pop();
                                showToast(t(route.expense ? 'Expense saved' : 'Expense added'));
                            }}
                        />
                    )}
                </PushView>
            ))}

            <StatusToast toast={toast} onDismiss={hideToast} />
        </View>
    );
}

function Columns({ count, cards }: { count: number; cards: readonly ReactNode[] }) {
    const shown = cards.filter((card) => card !== null);
    const rows = Array.from({ length: Math.ceil(shown.length / count) }, (_, row) =>
        shown.slice(row * count, (row + 1) * count),
    );
    return (
        <>
            {rows.map((row, at) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: a card keeps its place
                <View key={at} style={styles.columns}>
                    {row.map((card, column) => (
                        // biome-ignore lint/suspicious/noArrayIndexKey: a card keeps its place
                        <View key={column} style={styles.column}>
                            {card}
                        </View>
                    ))}
                </View>
            ))}
        </>
    );
}

export const StatsScreen = memo(StatsScreenView);

const STEP_MINUTES = 5;

function useNow(): [{ today: string; minute: number }, () => void] {
    const read = useCallback(
        () => ({
            today: todayKey(),
            minute: Math.floor(minutesOfDay(serverNow()) / STEP_MINUTES) * STEP_MINUTES,
        }),
        [],
    );
    const [now, setNow] = useState(read);

    const reread = useCallback(() => {
        const next = read();
        setNow((current) =>
            current.today === next.today && current.minute === next.minute ? current : next,
        );
    }, [read]);

    useEffect(() => {
        const subscription = AppState.addEventListener('change', (state) => {
            if (state === 'active') reread();
        });
        const timer = setInterval(reread, STEP_MINUTES * 60_000);
        return () => {
            subscription.remove();
            clearInterval(timer);
        };
    }, [reread]);

    return [now, reread];
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: color.canvas },
    content: { paddingBottom: space[12] },
    topRow: { flexDirection: 'row', alignItems: 'center', gap: space[3.5], paddingEnd: size.bleed },
    titleRow: { flex: 1 },
    periods: { flexShrink: 1 },
    columns: { flexDirection: 'row', alignItems: 'stretch', gap: space[3] },
    column: { flex: 1, minWidth: 0 },
    body: { gap: space[3.5], paddingHorizontal: size.bleed, paddingTop: space[3.5] },
});
