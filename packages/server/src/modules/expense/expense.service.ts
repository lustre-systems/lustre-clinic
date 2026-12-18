import { ERROR_CODE, LAB_EXPENSE_CATEGORY_ID, LAB_EXPENSE_CATEGORY_NAME, WS_EVENT } from '@lustre/shared';
import { and, asc, desc, eq, type SQL, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { branches, expenseCategories, expenses } from '../../db/schema.ts';
import { AppError, PG_ERROR, pgErrorCode } from '../../errors/AppError.ts';
import { broadcast } from '../../ws/index.ts';
import { branchService } from '../branch/branch.service.ts';
import type { CreateExpenseInput, UpdateCategoryInput, UpdateExpenseInput } from './expense.schema.ts';

type ExpenseCategory = typeof expenseCategories.$inferSelect;

interface Expense {
    id: string;
    categoryId: string;
    categoryName: string;
    month: string;
    amount: number;
    branchId: string | null;
    branchName: string | null;
    note: string | null;
    active: boolean;
    createdAt: Date;
}

export function monthStart(month: string): string {
    return `${month}-01`;
}

function monthOf(day: string): string {
    return day.slice(0, 7);
}

async function ensureLab(): Promise<void> {
    await db
        .insert(expenseCategories)
        .values({ id: LAB_EXPENSE_CATEGORY_ID, name: LAB_EXPENSE_CATEGORY_NAME })
        .onConflictDoNothing();
}

async function categoryById(id: string): Promise<ExpenseCategory> {
    if (id === LAB_EXPENSE_CATEGORY_ID) await ensureLab();
    const [row] = await db.select().from(expenseCategories).where(eq(expenseCategories.id, id)).limit(1);
    if (!row) throw AppError.notFound('expense category');
    return row;
}

async function assertNameFree(name: string, except?: string): Promise<void> {
    const [taken] = await db
        .select({ id: expenseCategories.id })
        .from(expenseCategories)
        .where(
            and(eq(expenseCategories.active, true), sql`lower(${expenseCategories.name}) = lower(${name})`),
        )
        .limit(1);
    if (taken && taken.id !== except) throw duplicateName();
}

function duplicateName(): AppError {
    return new AppError(ERROR_CODE.DUPLICATE_KEY, 'an expense category already has that name', 409);
}

async function namedUniquely<T>(write: () => Promise<T>): Promise<T> {
    try {
        return await write();
    } catch (err) {
        if (pgErrorCode(err) === PG_ERROR.UNIQUE_VIOLATION) throw duplicateName();
        throw err;
    }
}

function hasChanges(patch: object): boolean {
    return Object.values(patch).some((value) => value !== undefined);
}

async function selectExpenses(where: SQL): Promise<Expense[]> {
    const rows = await db
        .select({
            id: expenses.id,
            categoryId: expenses.categoryId,
            categoryName: expenseCategories.name,
            month: expenses.month,
            amount: expenses.amount,
            branchId: expenses.branchId,
            branchName: branches.name,
            note: expenses.note,
            active: expenses.active,
            createdAt: expenses.createdAt,
        })
        .from(expenses)
        .innerJoin(expenseCategories, eq(expenses.categoryId, expenseCategories.id))
        .leftJoin(branches, eq(expenses.branchId, branches.id))
        .where(where)
        .orderBy(desc(expenses.active), asc(expenses.createdAt));
    return rows.map((row) => ({ ...row, month: monthOf(row.month) }));
}

async function expenseById(id: string): Promise<Expense> {
    const [row] = await selectExpenses(eq(expenses.id, id));
    if (!row) throw AppError.notFound('expense');
    return row;
}

async function assertCategoryUsable(categoryId: string): Promise<void> {
    const category = await categoryById(categoryId);
    if (!category.active) {
        throw new AppError(ERROR_CODE.VALIDATION, 'that expense category was deleted', 422);
    }
}

export const expenseService = {
    async categories(): Promise<ExpenseCategory[]> {
        await ensureLab();
        return db
            .select()
            .from(expenseCategories)
            .orderBy(desc(expenseCategories.active), asc(expenseCategories.name));
    },

    async createCategory(name: string): Promise<ExpenseCategory> {
        await ensureLab();
        await assertNameFree(name);
        const [row] = await namedUniquely(() =>
            db.insert(expenseCategories).values({ id: Bun.randomUUIDv7(), name }).returning(),
        );
        if (!row) throw AppError.internal('expense category insert returned nothing');
        broadcast(WS_EVENT.EXPENSES_UPDATED, { id: row.id });
        return row;
    },

    async updateCategory({ id, ...patch }: UpdateCategoryInput): Promise<ExpenseCategory> {
        const current = await categoryById(id);
        if (!hasChanges(patch)) return current;
        if (patch.name !== undefined || patch.active === true) {
            await assertNameFree(patch.name ?? current.name, id);
        }
        const [row] = await namedUniquely(() =>
            db.update(expenseCategories).set(patch).where(eq(expenseCategories.id, id)).returning(),
        );
        if (!row) throw AppError.notFound('expense category');
        broadcast(WS_EVENT.EXPENSES_UPDATED, { id });
        return row;
    },

    list(month: string): Promise<Expense[]> {
        return selectExpenses(eq(expenses.month, monthStart(month)));
    },

    async create(input: CreateExpenseInput): Promise<Expense> {
        await assertCategoryUsable(input.categoryId);
        if (input.branchId) await branchService.byId(input.branchId);

        const id = Bun.randomUUIDv7();
        await db.insert(expenses).values({
            id,
            categoryId: input.categoryId,
            month: monthStart(input.month),
            amount: input.amount,
            branchId: input.branchId ?? null,
            note: input.note ?? null,
        });
        broadcast(WS_EVENT.EXPENSES_UPDATED, { id });
        return expenseById(id);
    },

    async update({ id, month, ...patch }: UpdateExpenseInput): Promise<Expense> {
        const current = await expenseById(id);
        if (!hasChanges({ month, ...patch })) return current;
        if (patch.categoryId !== undefined && patch.categoryId !== current.categoryId) {
            await assertCategoryUsable(patch.categoryId);
        }
        if (patch.branchId) await branchService.byId(patch.branchId);

        await db
            .update(expenses)
            .set({ ...patch, ...(month === undefined ? {} : { month: monthStart(month) }) })
            .where(eq(expenses.id, id));
        broadcast(WS_EVENT.EXPENSES_UPDATED, { id });
        return expenseById(id);
    },
};
