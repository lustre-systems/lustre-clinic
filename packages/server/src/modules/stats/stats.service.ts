import { and, asc, desc, eq, gte, isNull, lt, lte, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
    appointments,
    branches,
    expenseCategories,
    expenses,
    patients,
    payments,
    procedureTypes,
    visitProcedures,
    visits,
} from '../../db/schema.ts';
import { dayRange } from '../../util/time.ts';
import { balanceService } from '../balance/balance.service.ts';
import type { StatsPeriod, StatsSummaryInput } from './stats.schema.ts';

interface StatsSummary {
    from: Date;
    to: Date;
    appointments: {
        total: number;
        completed: number;
        cancelled: number;
        noShow: number;
        walkIns: number;
        stillBooked: number;
    };
    visits: {
        total: number;
        charged: number;
        collected: number;
        outstanding: number;
    };
    topProcedures: { procedureId: string; name: string; count: number; revenue: number }[];
}

interface BranchFigures {
    branchId: string;
    name: string;
    revenue: number;
    procedureCost: number;
    expenses: number;
    cost: number;
    profit: number;
    workingDays: number;
}

interface ExpenseLine {
    categoryId: string;
    name: string;
    amount: number;
}

interface StatsFigures {
    from: Date;
    to: Date;
    revenue: number;
    procedureCost: number;
    expenses: number;
    cost: number;
    profit: number;
    newPatients: number;
    branches: BranchFigures[];
    clinicWideExpenses: number;
    expenseLines: ExpenseLine[];
    withExpenses: boolean;
}

function amount(total: string | number | null): number {
    return total === null ? 0 : Number(total);
}

async function figuresFor(period: StatsPeriod): Promise<StatsFigures> {
    const first = dayRange(period.from, period.fromOffsetMinutes ?? period.offsetMinutes);
    const last = dayRange(period.to, period.offsetMinutes);
    const from = new Date(first.from.getTime() + (period.fromMinute ?? 0) * 60_000);
    const to =
        period.toMinute === undefined ? last.to : new Date(last.from.getTime() + period.toMinute * 60_000);

    const lineCost = db
        .select({
            visitId: visitProcedures.visitId,
            cost: sql<string>`SUM(${visitProcedures.unitCost} * ${visitProcedures.quantity})::bigint`.as(
                'cost',
            ),
        })
        .from(visitProcedures)
        .groupBy(visitProcedures.visitId)
        .as('line_cost');

    const localDay = sql`((${appointments.startsAt} AT TIME ZONE 'UTC') + make_interval(mins => ${period.offsetMinutes}))::date`;

    const byBranch = await db
        .select({
            branchId: branches.id,
            name: branches.name,
            revenue: sql<string>`COALESCE(SUM(${visits.chargedTotal}), 0)::bigint`,
            cost: sql<string>`COALESCE(SUM(${lineCost.cost}), 0)::bigint`,
            workingDays: sql<number>`COUNT(DISTINCT ${localDay})::int`,
        })
        .from(visits)
        .innerJoin(appointments, eq(visits.appointmentId, appointments.id))
        .innerJoin(branches, eq(appointments.branchId, branches.id))
        .leftJoin(lineCost, eq(lineCost.visitId, visits.id))
        .where(
            and(
                gte(appointments.startsAt, from),
                lt(appointments.startsAt, to),
                eq(appointments.isOpeningBalance, false),
                eq(appointments.isImported, false),
            ),
        )
        .groupBy(branches.id, branches.name)
        .orderBy(asc(branches.name));

    const [registered] = await db
        .select({ count: sql<number>`COUNT(*)::int` })
        .from(patients)
        .where(and(gte(patients.createdAt, from), lt(patients.createdAt, to), isNull(patients.legacyRef)));

    const spent = period.withExpenses ? await expensesIn(period.from, period.to) : [];

    const perBranch = new Map<string, BranchFigures>();
    for (const row of byBranch) {
        const revenue = amount(row.revenue);
        const procedureCost = amount(row.cost);
        perBranch.set(row.branchId, {
            branchId: row.branchId,
            name: row.name,
            revenue,
            procedureCost,
            expenses: 0,
            cost: procedureCost,
            profit: revenue - procedureCost,
            workingDays: row.workingDays,
        });
    }

    let clinicWideExpenses = 0;
    const lines = new Map<string, ExpenseLine>();
    for (const row of spent) {
        const line = lines.get(row.categoryId) ?? {
            categoryId: row.categoryId,
            name: row.categoryName,
            amount: 0,
        };
        line.amount += row.amount;
        lines.set(row.categoryId, line);

        if (row.branchId === null || row.branchName === null) {
            clinicWideExpenses += row.amount;
            continue;
        }
        const branch = perBranch.get(row.branchId) ?? {
            branchId: row.branchId,
            name: row.branchName,
            revenue: 0,
            procedureCost: 0,
            expenses: 0,
            cost: 0,
            profit: 0,
            workingDays: 0,
        };
        branch.expenses += row.amount;
        branch.cost = branch.procedureCost + branch.expenses;
        branch.profit = branch.revenue - branch.cost;
        perBranch.set(row.branchId, branch);
    }

    const branchRows = [...perBranch.values()].sort((a, b) => a.name.localeCompare(b.name));
    const revenue = branchRows.reduce((sum, row) => sum + row.revenue, 0);
    const procedureCost = branchRows.reduce((sum, row) => sum + row.procedureCost, 0);
    const expenseTotal = branchRows.reduce((sum, row) => sum + row.expenses, 0) + clinicWideExpenses;
    const cost = procedureCost + expenseTotal;

    return {
        from,
        to,
        revenue,
        procedureCost,
        expenses: expenseTotal,
        cost,
        profit: revenue - cost,
        newPatients: registered?.count ?? 0,
        branches: branchRows,
        clinicWideExpenses,
        expenseLines: [...lines.values()].sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name)),
        withExpenses: period.withExpenses ?? false,
    };
}

// An expense counts in a period when the first day of its month falls inside it.
function expensesIn(fromDay: string, toDay: string) {
    return db
        .select({
            categoryId: expenses.categoryId,
            categoryName: expenseCategories.name,
            branchId: expenses.branchId,
            branchName: branches.name,
            amount: sql<number>`SUM(${expenses.amount})::bigint`.mapWith(Number),
        })
        .from(expenses)
        .innerJoin(expenseCategories, eq(expenses.categoryId, expenseCategories.id))
        .leftJoin(branches, eq(expenses.branchId, branches.id))
        .where(and(eq(expenses.active, true), gte(expenses.month, fromDay), lte(expenses.month, toDay)))
        .groupBy(expenses.categoryId, expenseCategories.name, expenses.branchId, branches.name);
}

export const statsService = {
    overview(input: StatsPeriod): Promise<StatsFigures> {
        return figuresFor(input);
    },

    trend(periods: StatsPeriod[]): Promise<StatsFigures[]> {
        return Promise.all(periods.map(figuresFor));
    },

    async summary(input: StatsSummaryInput): Promise<StatsSummary> {
        const { from } = dayRange(input.from, input.offsetMinutes);
        const { to } = dayRange(input.to, input.offsetMinutes);

        const inPeriod = and(
            gte(appointments.startsAt, from),
            lt(appointments.startsAt, to),
            eq(appointments.isOpeningBalance, false),
            eq(appointments.isImported, false),
            ...(input.branchId ? [eq(appointments.branchId, input.branchId)] : []),
        );

        const [counts] = await db
            .select({
                total: sql<number>`COUNT(*)::int`,
                completed: sql<number>`COUNT(*) FILTER (WHERE ${appointments.status} = 'done')::int`,
                cancelled: sql<number>`COUNT(*) FILTER (WHERE ${appointments.status} = 'cancelled')::int`,
                noShow: sql<number>`COUNT(*) FILTER (WHERE ${appointments.status} = 'no_show')::int`,
                walkIns: sql<number>`COUNT(*) FILTER (WHERE ${appointments.channel} = 'walk_in')::int`,
                stillBooked: sql<number>`COUNT(*) FILTER (WHERE ${appointments.status} = 'booked')::int`,
            })
            .from(appointments)
            .where(inPeriod);

        const [visitTotals] = await db
            .select({
                total: sql<number>`COUNT(*)::int`,
                charged: sql<number>`COALESCE(SUM(${visits.chargedTotal}), 0)::int`,
            })
            .from(visits)
            .innerJoin(appointments, eq(visits.appointmentId, appointments.id))
            .where(inPeriod);

        const [collected] = await db
            .select({ total: sql<number>`COALESCE(SUM(${payments.amount}), 0)::int` })
            .from(payments)
            .where(and(gte(payments.paidAt, from), lt(payments.paidAt, to)));

        const topProcedures = await db
            .select({
                procedureId: procedureTypes.id,
                name: procedureTypes.name,
                count: sql<number>`SUM(${visitProcedures.quantity})::int`,
                revenue: sql<number>`SUM(${visitProcedures.unitPrice} * ${visitProcedures.quantity})::int`,
            })
            .from(visitProcedures)
            .innerJoin(visits, eq(visitProcedures.visitId, visits.id))
            .innerJoin(appointments, eq(visits.appointmentId, appointments.id))
            .innerJoin(procedureTypes, eq(visitProcedures.procedureId, procedureTypes.id))
            .where(inPeriod)
            .groupBy(procedureTypes.id, procedureTypes.name)
            .orderBy(desc(sql`SUM(${visitProcedures.quantity})`))
            .limit(10);

        const { total: outstanding } = await balanceService.outstanding();

        return {
            from,
            to,
            appointments: {
                total: counts?.total ?? 0,
                completed: counts?.completed ?? 0,
                cancelled: counts?.cancelled ?? 0,
                noShow: counts?.noShow ?? 0,
                walkIns: counts?.walkIns ?? 0,
                stillBooked: counts?.stillBooked ?? 0,
            },
            visits: {
                total: visitTotals?.total ?? 0,
                charged: visitTotals?.charged ?? 0,
                collected: collected?.total ?? 0,
                outstanding,
            },
            topProcedures,
        };
    },
};
