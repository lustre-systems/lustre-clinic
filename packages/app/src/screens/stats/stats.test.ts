import { describe, expect, it } from 'bun:test';
import { LAB_EXPENSE_CATEGORY_ID } from '@lustre/shared';
import {
    categoryAfterDelete,
    categoryLabel,
    countsExpenses,
    monthName,
    monthTotal,
    shiftMonth,
} from './expenses';
import {
    branchLines,
    branchOrder,
    chartPoints,
    comparisonRange,
    costSlices,
    deltaOf,
    emptyLead,
    hasSplit,
    labelsApart,
    leadOf,
    ledgerRoster,
    pairPoints,
    scaleTicks,
    shownTakings,
    tapTile,
    trendSlots,
    WIDE_MONTHS,
    YEARS,
} from './stats';

const TODAY = '2026-10-14';

describe('the points each pill draws', () => {
    it('is the last seven days for Today, ending today', () => {
        const slots = trendSlots('today', TODAY);
        expect(slots).toHaveLength(7);
        expect(slots[0]?.range.from).toBe('2026-10-08');
        expect(slots.at(-1)?.range).toMatchObject({ from: TODAY, to: TODAY });
        expect(slots.at(-1)?.axis).toBe('Today');
        expect(slots[0]?.axis).toBe('Thu');
    });

    it('is eight weeks starting Sunday for This week, the last cut at today', () => {
        const slots = trendSlots('week', TODAY);
        expect(slots).toHaveLength(8);
        expect(slots.at(-1)?.range).toMatchObject({ from: '2026-10-11', to: TODAY });
        expect(slots.at(-2)?.range).toMatchObject({ from: '2026-10-04', to: '2026-10-10' });
        expect(slots.at(-1)?.name).toBe('This week');
        expect(slots.at(-2)?.name).toBe('Week of 4 Oct');
    });

    it('is six whole months for This month, the last running to today', () => {
        const slots = trendSlots('month', TODAY);
        expect(slots.map((slot) => slot.axis)).toEqual(['May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct']);
        expect(slots[4]?.range).toMatchObject({ from: '2026-09-01', to: '2026-09-30' });
        expect(slots[4]?.name).toBe('September');
        expect(slots.at(-1)?.range).toMatchObject({ from: '2026-10-01', to: TODAY });
    });

    it('is one point a year for This year', () => {
        const slots = trendSlots('year', TODAY);
        expect(slots).toHaveLength(YEARS);
        expect(slots.at(-2)?.range).toMatchObject({ from: '2025-01-01', to: '2025-12-31' });
        expect(slots.at(-1)?.range).toMatchObject({ from: '2026-01-01', to: TODAY });
    });

    it('names the points in the language asked for, whatever the screen was drawn in first', () => {
        const ar = trendSlots('week', TODAY, 'ar');
        expect(ar.at(-1)?.name).toBe('هذا الأسبوع');
        expect(ar.at(-2)?.axis).not.toContain('Oct');
    });

    it('carries the offset of each end’s own day, as the server wants', () => {
        const year = trendSlots('year', TODAY).at(-1)?.range;
        expect(year?.fromOffsetMinutes).toBe(120);
        expect(year?.offsetMinutes).toBe(180);
    });
});

describe('the same stretch the period before', () => {
    const now = 10 * 60;

    it('is yesterday up to this minute, for today', () => {
        expect(comparisonRange('today', TODAY, now)?.range).toMatchObject({
            from: '2026-10-13',
            to: '2026-10-13',
            toMinute: now,
        });
    });

    it('is last week from Sunday to the same weekday', () => {
        expect(comparisonRange('week', TODAY, now)?.range).toMatchObject({
            from: '2026-10-04',
            to: '2026-10-07',
        });
    });

    it('is last month to the same day, cut at the month’s end', () => {
        expect(comparisonRange('month', TODAY, now)?.range).toMatchObject({
            from: '2026-09-01',
            to: '2026-09-14',
        });
        expect(comparisonRange('month', '2026-03-31', now)?.range).toMatchObject({
            from: '2026-02-01',
            to: '2026-02-28',
        });
    });

    it('is last year to the same date', () => {
        expect(comparisonRange('year', TODAY, now)?.range).toMatchObject({
            from: '2025-01-01',
            to: '2025-10-14',
        });
        expect(comparisonRange('year', TODAY, now)?.label).toBe('last year');
    });

    it('is nothing for all time', () => {
        expect(comparisonRange('all', TODAY, now)).toBeNull();
    });
});

describe('years before the clinic’s first', () => {
    const empty = { revenue: 0, cost: 0, profit: 0, newPatients: 0, expenses: 0, branches: [] };
    const busy = { revenue: 10, cost: 0, profit: 10, newPatients: 1, expenses: 0, branches: [{}] };

    it('are dropped from the front only', () => {
        expect(emptyLead([empty, empty, busy, empty, busy])).toBe(2);
    });

    it('never drop the current year', () => {
        expect(emptyLead([empty, empty, empty])).toBe(2);
    });

    it('keep a year that only has expenses in it', () => {
        const billed = { ...empty, cost: 5, profit: -5, expenses: 5 };
        expect(emptyLead([empty, billed, busy])).toBe(1);
    });
});

describe('the change on the point before', () => {
    it('is a whole percentage, good when it went up', () => {
        expect(deltaOf(112, 100, 'profit')).toEqual({ percent: 12, up: true, flat: false, good: true });
        expect(deltaOf(88, 100, 'revenue')).toEqual({ percent: 12, up: false, flat: false, good: false });
    });

    it('is good for cost when it went down', () => {
        expect(deltaOf(80, 100, 'cost')?.good).toBe(true);
        expect(deltaOf(120, 100, 'cost')?.good).toBe(false);
    });

    it('is neither good nor bad when it rounds to no change', () => {
        expect(deltaOf(100, 100, 'profit')).toEqual({ percent: 0, up: false, flat: true, good: false });
        expect(deltaOf(1001, 1000, 'cost')).toEqual({ percent: 0, up: false, flat: true, good: false });
    });

    it('is nothing from zero or with nothing before', () => {
        expect(deltaOf(50, 0, 'profit')).toBeNull();
        expect(deltaOf(50, undefined, 'profit')).toBeNull();
    });
});

describe('branches', () => {
    const point = (maadi: number, zamalek: number) => ({
        branches: [
            { branchId: 'z', name: 'Zamalek', profit: zamalek },
            { branchId: 'm', name: 'Maadi', profit: maadi },
        ],
    });

    it('stack the biggest earner at the bottom, in one order across the chart', () => {
        expect(branchOrder([point(60, 40), point(50, 30)]).map((b) => b.name)).toEqual(['Maadi', 'Zamalek']);
    });

    it('keep a branch that only shows up outside the charted points in the list', () => {
        const order = [{ branchId: 'm', name: 'Maadi' }];
        const focus = [
            { branchId: 'old', name: 'Heliopolis' },
            { branchId: 'm', name: 'Maadi' },
        ];
        expect(ledgerRoster(order, focus).map((row) => row.branchId)).toEqual(['m', 'old']);
        expect(ledgerRoster(order, [])).toEqual(order);
    });

    it('have no split to tap for when only one branch was open', () => {
        const day = { branches: [{ branchId: 'm', name: 'Maadi', profit: 500 }] };
        expect(hasSplit([day, day])).toBe(false);
        expect(hasSplit([day, point(60, 40)])).toBe(true);
    });
});

describe('the branch chart scale', () => {
    it('steps in round numbers and tops out at or above the tallest bar', () => {
        expect(scaleTicks(5_569_500)).toEqual([2_000_000, 4_000_000, 6_000_000]);
        expect(scaleTicks(6_000_000)).toEqual([2_000_000, 4_000_000, 6_000_000]);
        expect(scaleTicks(890)).toEqual([500, 1_000]);
        expect(scaleTicks(120)).toEqual([50, 100, 150]);
    });

    it('draws no scale when nothing is above zero', () => {
        expect(scaleTicks(0)).toEqual([]);
        expect(scaleTicks(-300)).toEqual([]);
    });
});

describe('the cost split', () => {
    const row = (key: string, amount: number) => ({ key, label: key, amount });

    it('gives each cost its share of the total', () => {
        const slices = costSlices([
            row('procedures', 3_052_000),
            row('mistakes', 3_000_000),
            row('rent', 200_000),
        ]);
        expect(slices.map((slice) => slice.percent)).toEqual([49, 48, 3]);
    });

    it('shows no shares when there is nothing to split', () => {
        expect(costSlices([row('procedures', 0)])).toEqual([{ ...row('procedures', 0), percent: null }]);
    });
});

describe('laying the chart out', () => {
    const box = { width: 326, height: 120, pad: 18, top: 28, bottom: 30 };

    it('spreads the points across the width and puts the highest at the top', () => {
        const points = chartPoints([10, 30, 20], box);
        expect(points.map((p) => p.x)).toEqual([18, 163, 308]);
        const [low, high, mid] = points.map((p) => p.y);
        expect(high).toBeLessThan(mid ?? 0);
        expect(mid).toBeLessThan(low ?? 0);
        expect(high).toBeGreaterThanOrEqual(box.top);
        expect(low).toBeLessThanOrEqual(box.height - box.bottom);
    });

    it('puts one point in the middle and draws equal values level', () => {
        expect(chartPoints([5], box)[0]?.x).toBe(163);
        const flat = chartPoints([0, 0, 0], box).map((p) => p.y);
        expect(new Set(flat).size).toBe(1);
    });
});

describe('how people pay', () => {
    it('leaves "other" off and totals what is left, so the shares add up', () => {
        const shown = shownTakings({
            total: 1_000,
            byMethod: [
                { method: 'cash' as const, amount: 600, count: 3 },
                { method: 'other' as const, amount: 100, count: 1 },
                { method: 'visa' as const, amount: 300, count: 2 },
            ],
        });
        expect(shown.byMethod.map((row) => row.method)).toEqual(['cash', 'visa']);
        expect(shown.total).toBe(900);
    });
});

describe('deleting the category an expense form has selected', () => {
    it('keeps a saved expense on its own category', () => {
        expect(categoryAfterDelete('lab', 'lab', 'lab', 'rent')).toBe('lab');
    });

    it('moves a new expense to the next category, or to none when none is left', () => {
        expect(categoryAfterDelete('lab', 'lab', null, 'rent')).toBe('rent');
        expect(categoryAfterDelete('lab', 'lab', null, null)).toBeNull();
    });

    it('moves a saved expense off a category picked in this form', () => {
        expect(categoryAfterDelete('rent', 'rent', 'lab', 'water')).toBe('water');
    });

    it('leaves the selection alone when another category is deleted', () => {
        expect(categoryAfterDelete('lab', 'rent', null, 'water')).toBe('lab');
    });
});

describe('monthly expenses on the Stats screen', () => {
    it('count only where whole months add up: month, year and all time', () => {
        expect(['today', 'week', 'month', 'year', 'all'].filter((p) => countsExpenses(p as never))).toEqual([
            'month',
            'year',
            'all',
        ]);
    });

    it('step a month at a time across the year', () => {
        expect(shiftMonth('2026-12', 1)).toBe('2027-01');
        expect(shiftMonth('2026-01', -1)).toBe('2025-12');
        expect(monthName('2026-12', 'en')).toBe('December 2026');
    });

    it('add up only the active ones', () => {
        expect(
            monthTotal([
                { amount: 100, active: true },
                { amount: 50, active: false },
                { amount: 25, active: true },
            ]),
        ).toBe(125);
    });

    it('translate the default Lab category until the clinic renames it', () => {
        expect(categoryLabel({ id: LAB_EXPENSE_CATEGORY_ID, name: 'Lab' }, 'ar')).toBe('المعمل');
        expect(categoryLabel({ id: LAB_EXPENSE_CATEGORY_ID, name: 'Dental lab' }, 'ar')).toBe('Dental lab');
        expect(categoryLabel({ id: 'other', name: 'Lab' }, 'ar')).toBe('Lab');
    });
});

describe('each branch’s own figures', () => {
    const row = (branchId: string, profit: number, workingDays: number) => ({
        branchId,
        name: branchId,
        revenue: profit + 100,
        cost: 100,
        profit,
        workingDays,
    });

    it('follow the legend order and lead with the charted metric', () => {
        const point = { branches: [row('a', 300, 3), row('b', 900, 2)] };
        const lines = branchLines(point, [{ branchId: 'b' }, { branchId: 'a' }], 'revenue');
        expect(lines.map((line) => [line.branchId, line.lead, line.perDay])).toEqual([
            ['b', 'revenue', 450],
            ['a', 'revenue', 100],
        ]);
    });

    it('chart profit on the branch rows when new patients are picked, since branches have no count of their own', () => {
        expect(leadOf('newPatients')).toBe('profit');
        expect(leadOf('cost')).toBe('cost');
    });

    it('lead with profit when new patients are charted, and skip a per-day figure with no working days', () => {
        const [line] = branchLines({ branches: [row('a', -500, 0)] }, [{ branchId: 'a' }], 'newPatients');
        expect(line).toMatchObject({ lead: 'profit', perDay: null, profit: -500 });
    });
});

describe('tapTile', () => {
    it('one tile replaces another', () => {
        expect(tapTile(['profit'], 'revenue')).toEqual(['revenue']);
        expect(tapTile(['revenue'], 'newPatients')).toEqual(['newPatients']);
        expect(tapTile(['cost'], 'cost')).toEqual(['cost']);
    });

    it('revenue and cost join each other, whichever came first', () => {
        expect(tapTile(['revenue'], 'cost')).toEqual(['revenue', 'cost']);
        expect(tapTile(['cost'], 'revenue')).toEqual(['cost', 'revenue']);
    });

    it('tapping one of the pair takes it off, and any other tile replaces both', () => {
        expect(tapTile(['revenue', 'cost'], 'revenue')).toEqual(['cost']);
        expect(tapTile(['revenue', 'cost'], 'cost')).toEqual(['revenue']);
        expect(tapTile(['revenue', 'cost'], 'profit')).toEqual(['profit']);
    });
});

describe('pairPoints', () => {
    const box = { width: 400, height: 150, start: 20, end: 80, top: 10, bottom: 30 };

    it('draws both lines on one scale, the larger amount higher', () => {
        const [first, last] = pairPoints([100, 200], [50, 60], box);
        expect(first?.x).toBe(20);
        expect(last?.x).toBe(320);
        expect(last?.top).toBe(10);
        expect(first && first.top < first.under).toBe(true);
    });

    it('lets the lines cross in a month that lost money', () => {
        const [point] = pairPoints([40], [90], box);
        expect(point && point.top > point.under).toBe(true);
        expect(point?.x).toBe(170);
    });

    it('has a place for a month with nothing in it, and nothing for no months', () => {
        expect(pairPoints([], [], box)).toEqual([]);
        for (const point of pairPoints([0, 0], [0, 0], box)) {
            expect(Number.isFinite(point.top) && Number.isFinite(point.under)).toBe(true);
        }
    });
});

describe('labelsApart', () => {
    it('leaves labels level with lines that are far enough apart', () => {
        expect(labelsApart(10, 80, 36, 120)).toEqual([10, 80]);
        expect(labelsApart(80, 10, 36, 120)).toEqual([80, 10]);
    });

    it('separates them when the lines meet, without leaving the chart', () => {
        expect(labelsApart(60, 60, 36, 120)).toEqual([42, 78]);
        expect(labelsApart(120, 120, 36, 120)).toEqual([84, 120]);
    });
});

describe('a wide screen', () => {
    it('asks for the whole year behind this month', () => {
        const slots = trendSlots('month', TODAY, 'en', WIDE_MONTHS);
        expect(slots).toHaveLength(12);
        expect(slots.at(-1)?.name).toBe('This month');
        expect(slots[0]?.range.from.slice(0, 7)).toBe('2025-11');
    });
});
