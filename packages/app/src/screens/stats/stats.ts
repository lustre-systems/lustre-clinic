import { type Locale, localizeCopy, type PaymentMethod } from '@lustre/shared';
import { getLocale } from '../../i18n/runtime';
import { addDays, addMonths, keyParts, offsetForDate, weekdayOf } from '../day/time';
import { type DateRange, FIRST_RECORD, type Period } from './money';

export const METRICS = ['profit', 'revenue', 'cost', 'newPatients'] as const;

export type Metric = (typeof METRICS)[number];

export const METRIC_LABEL: Record<Metric, string> = {
    profit: 'Profit',
    revenue: 'Revenue',
    cost: 'Cost',
    newPatients: 'New patients',
};

export function isMoney(metric: Metric): boolean {
    return metric !== 'newPatients';
}

type Figures = { revenue: number; cost: number; profit: number; newPatients: number };

export function metricOf(figures: Figures, metric: Metric): number {
    return figures[metric];
}

export type StatsRange = DateRange & { fromMinute?: number; toMinute?: number };

export type TrendSlot = {
    range: StatsRange;
    axis: string;
    name: string;
};

export const YEARS = 12;

/** A wide screen has room for the whole year behind this month. */
export const WIDE_MONTHS = 12;

const DAYS = 7;
const WEEKS = 8;
const MONTHS = 6;

const HOUR = 60;

const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const MONTHS_SHORT = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
] as const;

export const MONTHS_LONG = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
] as const;

function rangeOf(
    from: string,
    to: string,
    minutes: { fromMinute?: number; toMinute?: number } = {},
): StatsRange {
    const start = from < FIRST_RECORD ? FIRST_RECORD : from;
    return {
        from: start,
        to,
        offsetMinutes: offsetForDate(to),
        fromOffsetMinutes: offsetForDate(start),
        ...minutes,
    };
}

function monthEnd(key: string): string {
    return addDays(addMonths(`${key.slice(0, 7)}-01`, 1), -1);
}

export function trendSlots(
    period: Period,
    today: string,
    locale: Locale = getLocale(),
    months: number = MONTHS,
): TrendSlot[] {
    const say = (copy: string, vars?: Record<string, string | number>) => localizeCopy(locale, copy, vars);
    const month = (key: string) => say(MONTHS_SHORT[keyParts(key).month - 1] ?? '');
    const weekday = (key: string) => say(WEEKDAYS_SHORT[weekdayOf(key)] ?? '');

    if (period === 'today') {
        return Array.from({ length: DAYS }, (_, i) => {
            const back = DAYS - 1 - i;
            const key = addDays(today, -back);
            const label = back === 0 ? say('Today') : weekday(key);
            const name = back === 0 ? label : `${weekday(key)} ${keyParts(key).day} ${month(key)}`;
            return { range: rangeOf(key, key), axis: label, name };
        });
    }

    if (period === 'week') {
        const thisWeek = addDays(today, -weekdayOf(today));
        return Array.from({ length: WEEKS }, (_, i) => {
            const back = WEEKS - 1 - i;
            const start = addDays(thisWeek, -7 * back);
            const end = back === 0 ? today : addDays(start, 6);
            const axis = `${keyParts(start).day} ${month(start)}`;
            return {
                range: rangeOf(start, end),
                axis,
                name: back === 0 ? say('This week') : say('Week of {date}', { date: axis }),
            };
        });
    }

    if (period === 'month') {
        const thisMonth = `${today.slice(0, 7)}-01`;
        return Array.from({ length: months }, (_, i) => {
            const back = months - 1 - i;
            const start = addMonths(thisMonth, -back);
            const end = back === 0 ? today : addDays(addMonths(start, 1), -1);
            return {
                range: rangeOf(start, end),
                axis: month(start),
                name: back === 0 ? say('This month') : say(MONTHS_LONG[keyParts(start).month - 1] ?? ''),
            };
        });
    }

    const year = keyParts(today).year;
    return Array.from({ length: YEARS }, (_, i) => {
        const back = YEARS - 1 - i;
        const y = year - back;
        return {
            range: rangeOf(`${y}-01-01`, back === 0 ? today : `${y}-12-31`),
            axis: String(y),
            name: back === 0 ? say('This year') : String(y),
        };
    });
}

export function comparisonRange(
    period: Period,
    today: string,
    nowMinute: number,
    locale: Locale = getLocale(),
): { range: StatsRange; label: string } | null {
    const say = (copy: string) => localizeCopy(locale, copy);
    const upTo = { toMinute: Math.min(24 * HOUR, nowMinute) };

    if (period === 'today') {
        const day = addDays(today, -1);
        return { range: rangeOf(day, day, upTo), label: say('yesterday') };
    }
    if (period === 'week') {
        const end = addDays(today, -7);
        return { range: rangeOf(addDays(end, -weekdayOf(end)), end, upTo), label: say('last week') };
    }
    if (period === 'month') {
        const start = addMonths(`${today.slice(0, 7)}-01`, -1);
        const sameDay = `${start.slice(0, 7)}-${today.slice(8, 10)}`;
        const end = [sameDay, monthEnd(start)].sort()[0] ?? start;
        return { range: rangeOf(start, end, upTo), label: say('last month') };
    }
    if (period === 'year') {
        const start = `${keyParts(today).year - 1}-01-01`;
        const sameDay = `${start.slice(0, 4)}${today.slice(4)}`;
        const end = [sameDay, monthEnd(`${sameDay.slice(0, 8)}01`)].sort()[0] ?? start;
        return { range: rangeOf(start, end, upTo), label: say('last year') };
    }
    return null;
}

/** What the tiles have put on the chart, in the order they were tapped. */
export type Picks = readonly [Metric] | readonly [Metric, Metric];

const OTHER: Partial<Record<Metric, Metric>> = { revenue: 'cost', cost: 'revenue' };

/** Revenue and cost can share the chart: tapping the second adds it, tapping a lit one takes it off. */
export function tapTile(picks: Picks, tapped: Metric): Picks {
    if (picks.length === 2) {
        const left = picks.find((metric) => metric !== tapped);
        return picks.includes(tapped) && left ? [left] : [tapped];
    }
    return picks[0] === OTHER[tapped] ? [picks[0], tapped] : [tapped];
}

export function pairPoints(
    top: readonly number[],
    under: readonly number[],
    box: { width: number; height: number; start: number; end: number; top: number; bottom: number },
): { x: number; top: number; under: number }[] {
    const all = [...top, ...under];
    if (all.length === 0) return [];
    const min = Math.min(...all);
    const max = Math.max(...all);
    const spread = max - min || Math.max(Math.abs(max), 1);
    const lo = min - spread * 0.1;
    const base = box.height - box.bottom;
    const y = (value: number) => base - ((value - lo) / (max - lo || 1)) * (base - box.top);
    const n = top.length;
    const room = box.width - box.start - box.end;
    return top.map((value, i) => ({
        x: box.start + (n === 1 ? room / 2 : (i * room) / (n - 1)),
        top: y(value),
        under: y(under[i] ?? 0),
    }));
}

/** Where two labels sit beside their lines: level with them, or pushed apart when the lines nearly meet. */
export function labelsApart(top: number, under: number, room: number, floor: number): [number, number] {
    const gap = Math.max(Math.abs(under - top), room);
    const lower = Math.min((top + under + gap) / 2, floor);
    return under >= top ? [lower - gap, lower] : [lower, lower - gap];
}

type Point = Figures & { expenses: number; branches: readonly unknown[] };

export function emptyLead(points: readonly Point[]): number {
    let lead = 0;
    while (
        lead < points.length - 1 &&
        points[lead]?.revenue === 0 &&
        points[lead]?.newPatients === 0 &&
        points[lead]?.expenses === 0 &&
        points[lead]?.branches.length === 0
    ) {
        lead++;
    }
    return lead;
}

export type Delta = { percent: number; up: boolean; flat: boolean; good: boolean };

export function deltaOf(current: number, previous: number | undefined, metric: Metric): Delta | null {
    if (previous === undefined || previous <= 0) return null;
    const percent = Math.round(((current - previous) / previous) * 100);
    const up = percent > 0;
    const flat = percent === 0;
    return { percent: Math.abs(percent), up, flat, good: !flat && (metric === 'cost' ? !up : up) };
}

type BranchPoint = { branches: readonly { branchId: string; name: string; profit: number }[] };

export function branchOrder(points: readonly BranchPoint[]): { branchId: string; name: string }[] {
    const total = new Map<string, { branchId: string; name: string; profit: number }>();
    for (const point of points) {
        for (const row of point.branches) {
            const entry = total.get(row.branchId) ?? { branchId: row.branchId, name: row.name, profit: 0 };
            entry.profit += row.profit;
            total.set(row.branchId, entry);
        }
    }
    return [...total.values()]
        .sort((a, b) => b.profit - a.profit || a.name.localeCompare(b.name))
        .map(({ branchId, name }) => ({ branchId, name }));
}

export function scaleTicks(max: number): number[] {
    if (max <= 0) return [];
    const raw = max / 3;
    const magnitude = 10 ** Math.floor(Math.log10(raw));
    const step = ([1, 2, 2.5, 5, 10].find((m) => m * magnitude >= raw) ?? 10) * magnitude;
    const ticks: number[] = [];
    for (let tick = step; tick < max + step; tick += step) ticks.push(tick);
    return ticks;
}

export function ledgerRoster(
    order: readonly { branchId: string; name: string }[],
    focus: readonly { branchId: string; name: string }[],
): { branchId: string; name: string }[] {
    const known = new Set(order.map((row) => row.branchId));
    const extra = focus
        .filter((row) => !known.has(row.branchId))
        .map(({ branchId, name }) => ({ branchId, name }));
    return [...order, ...extra];
}

export type CostSlice = { key: string; label: string; amount: number; percent: number | null };

export function costSlices(rows: readonly Omit<CostSlice, 'percent'>[]): CostSlice[] {
    const total = rows.reduce((sum, row) => sum + Math.max(0, row.amount), 0);
    return rows.map((row) => ({
        ...row,
        percent: total > 0 ? Math.round((Math.max(0, row.amount) / total) * 100) : null,
    }));
}

export function hasSplit(points: readonly BranchPoint[]): boolean {
    return points.some((point) => point.branches.length > 1);
}

export function chartPoints(
    values: readonly number[],
    box: { width: number; height: number; pad: number; top: number; bottom: number },
): { x: number; y: number }[] {
    const n = values.length;
    if (n === 0) return [];
    const min = Math.min(...values);
    const max = Math.max(...values);
    const spread = max - min || Math.max(Math.abs(max), 1);
    const lo = min - spread * 0.15;
    const hi = max + spread * 0.05;
    const base = box.height - box.bottom;
    const x = (i: number) => (n === 1 ? box.width / 2 : box.pad + (i * (box.width - 2 * box.pad)) / (n - 1));
    const y = (v: number) => base - ((v - lo) / (hi - lo)) * (base - box.top);
    return values.map((v, i) => ({ x: x(i), y: y(v) }));
}

const SHOWN_METHODS: readonly PaymentMethod[] = ['cash', 'visa', 'instapay'];

type Takings = {
    total: number;
    byMethod: readonly { method: PaymentMethod; amount: number; count: number }[];
};

export function shownTakings<T extends Takings>(takings: T): T {
    const byMethod = takings.byMethod.filter((row) => SHOWN_METHODS.includes(row.method));
    return { ...takings, byMethod, total: byMethod.reduce((sum, row) => sum + row.amount, 0) };
}

export type BranchRowFigures = {
    branchId: string;
    name: string;
    revenue: number;
    cost: number;
    profit: number;
    workingDays: number;
};

export type BranchLine = BranchRowFigures & { lead: Exclude<Metric, 'newPatients'>; perDay: number | null };

export function leadOf(metric: Metric): BranchLine['lead'] {
    return metric === 'newPatients' ? 'profit' : metric;
}

export function branchLines(
    point: { branches: readonly BranchRowFigures[] },
    order: readonly { branchId: string }[],
    metric: Metric,
): BranchLine[] {
    const lead = leadOf(metric);
    const rank = new Map(order.map((row, index) => [row.branchId, index]));
    return [...point.branches]
        .sort((a, b) => (rank.get(a.branchId) ?? order.length) - (rank.get(b.branchId) ?? order.length))
        .map((row) => ({
            ...row,
            lead,
            perDay: row.workingDays > 0 ? Math.round(row.profit / row.workingDays) : null,
        }));
}
