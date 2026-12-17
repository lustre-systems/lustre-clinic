import type { RouterInput, RouterOutput } from '../../types';
import { getDb } from '../db';
import { clinicDayOf, dayRange } from '../rules';
import type { Dated } from '../wire';
import { balanceHandlers, rangeOf } from './balance';

type StatsSummary = Dated<RouterOutput['stats']['summary']>;
type StatsFigures = Dated<RouterOutput['stats']['overview']>;
type StatsPeriod = RouterInput['stats']['overview'];
type BranchFigures = StatsFigures['branches'][number];
type Tally = BranchFigures & { days: Set<string> };

function figuresFor(period: StatsPeriod): StatsFigures {
    const db = getDb();
    const days = rangeOf(period);
    const offsetMinutes = period.offsetMinutes ?? 0;
    const from = new Date(days.from.getTime() + (period.fromMinute ?? 0) * 60_000);
    const to =
        period.toMinute === undefined
            ? days.to
            : new Date(dayRange(period.to, offsetMinutes).from.getTime() + period.toMinute * 60_000);

    const inPeriod = new Map(
        db.appointments
            .filter(
                (row) =>
                    row.startsAt >= from && row.startsAt < to && !row.isOpeningBalance && !row.isImported,
            )
            .map((row) => [row.id, row]),
    );

    const tally = new Map<string, Tally>();
    for (const visit of db.visits) {
        const appointment = inPeriod.get(visit.appointmentId);
        if (!appointment) continue;

        const name = db.branches.find((row) => row.id === appointment.branchId)?.name ?? '';
        const entry = tally.get(appointment.branchId) ?? blank(appointment.branchId, name);
        const cost = db.visitProcedures
            .filter((line) => line.visitId === visit.id)
            .reduce((sum, line) => sum + line.unitCost * line.quantity, 0);

        entry.revenue += visit.chargedTotal;
        entry.procedureCost += cost;
        entry.days.add(clinicDayOf(appointment.startsAt, offsetMinutes).from.toISOString());
        tally.set(appointment.branchId, entry);
    }

    const newPatients = db.patients.filter(
        (row) => row.createdAt >= from && row.createdAt < to && row.legacyRef === null,
    ).length;

    const withExpenses = period.withExpenses ?? false;
    let clinicWideExpenses = 0;
    const lines = new Map<string, StatsFigures['expenseLines'][number]>();
    for (const row of withExpenses ? db.expenses : []) {
        const first = `${row.month}-01`;
        if (!row.active || first < period.from || first > period.to) continue;

        const name = db.expenseCategories.find((category) => category.id === row.categoryId)?.name ?? '';
        const line = lines.get(row.categoryId) ?? { categoryId: row.categoryId, name, amount: 0 };
        line.amount += row.amount;
        lines.set(row.categoryId, line);

        const branchName = row.branchId
            ? db.branches.find((branch) => branch.id === row.branchId)?.name
            : null;
        if (!row.branchId || branchName === undefined || branchName === null) {
            clinicWideExpenses += row.amount;
            continue;
        }
        const entry = tally.get(row.branchId) ?? blank(row.branchId, branchName);
        entry.expenses += row.amount;
        tally.set(row.branchId, entry);
    }

    const branches = [...tally.values()]
        .map(({ days, ...row }) => {
            const cost = row.procedureCost + row.expenses;
            return { ...row, cost, profit: row.revenue - cost, workingDays: days.size };
        })
        .sort((a, b) => a.name.localeCompare(b.name));
    const revenue = branches.reduce((sum, row) => sum + row.revenue, 0);
    const procedureCost = branches.reduce((sum, row) => sum + row.procedureCost, 0);
    const expenses = branches.reduce((sum, row) => sum + row.expenses, 0) + clinicWideExpenses;
    const cost = procedureCost + expenses;

    return {
        from,
        to,
        revenue,
        procedureCost,
        expenses,
        cost,
        profit: revenue - cost,
        newPatients,
        branches,
        clinicWideExpenses,
        expenseLines: [...lines.values()].sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name)),
        withExpenses,
    };
}

function blank(branchId: string, name: string): Tally {
    return {
        branchId,
        name,
        revenue: 0,
        procedureCost: 0,
        expenses: 0,
        cost: 0,
        profit: 0,
        workingDays: 0,
        days: new Set<string>(),
    };
}

export const statsHandlers = {
    overview(input: RouterInput['stats']['overview']): StatsFigures {
        return figuresFor(input);
    },

    trend(input: RouterInput['stats']['trend']): StatsFigures[] {
        return input.periods.map(figuresFor);
    },

    summary(input: RouterInput['stats']['summary']): StatsSummary {
        const db = getDb();
        const offsetMinutes = input.offsetMinutes ?? 0;
        const { from } = dayRange(input.from, offsetMinutes);
        const { to } = dayRange(input.to, offsetMinutes);

        const inPeriod = db.appointments.filter(
            (row) =>
                row.startsAt >= from &&
                row.startsAt < to &&
                !row.isOpeningBalance &&
                (input.branchId ? row.branchId === input.branchId : true),
        );

        const ids = new Set(inPeriod.map((row) => row.id));
        const visits = db.visits.filter((visit) => ids.has(visit.appointmentId));

        const collected = db.payments
            .filter((payment) => payment.paidAt >= from && payment.paidAt < to)
            .reduce((sum, payment) => sum + payment.amount, 0);

        const visitIds = new Set(visits.map((visit) => visit.id));
        const tally = new Map<string, { name: string; count: number; revenue: number }>();

        for (const line of db.visitProcedures) {
            if (!visitIds.has(line.visitId)) continue;

            const name = db.procedureTypes.find((row) => row.id === line.procedureId)?.name ?? 'Procedure';
            const entry = tally.get(line.procedureId) ?? { name, count: 0, revenue: 0 };
            entry.count += line.quantity;
            entry.revenue += line.unitPrice * line.quantity;
            tally.set(line.procedureId, entry);
        }

        const topProcedures = [...tally.entries()]
            .map(([procedureId, entry]) => ({ procedureId, ...entry }))
            .sort((a, b) => b.count - a.count)
            .slice(0, 10);

        const countOf = (predicate: (row: (typeof inPeriod)[number]) => boolean): number =>
            inPeriod.filter(predicate).length;

        return {
            from,
            to,
            appointments: {
                total: inPeriod.length,
                completed: countOf((row) => row.status === 'done'),
                cancelled: countOf((row) => row.status === 'cancelled'),
                noShow: countOf((row) => row.status === 'no_show'),
                walkIns: countOf((row) => row.channel === 'walk_in'),
                stillBooked: countOf((row) => row.status === 'booked'),
            },
            visits: {
                total: visits.length,
                charged: visits.reduce((sum, visit) => sum + visit.chargedTotal, 0),
                collected,
                outstanding: balanceHandlers.outstanding().total,
            },
            topProcedures,
        };
    },
};
