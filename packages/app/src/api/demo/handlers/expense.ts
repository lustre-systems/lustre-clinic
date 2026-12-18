import { ERROR_CODE, LAB_EXPENSE_CATEGORY_ID, LAB_EXPENSE_CATEGORY_NAME, WS_EVENT } from '@lustre/shared';
import type { RouterInput, RouterOutput } from '../../types';
import { type ExpenseCategoryRow, type ExpenseRow, getDb, save } from '../db';
import { broadcast } from '../events';
import { assertAmount, assignDefined, DemoError, uuidv7 } from '../rules';
import type { Dated } from '../wire';
import { branchHandlers } from './branch';

type Category = Dated<RouterOutput['expense']['categories'][number]>;
type Expense = Dated<RouterOutput['expense']['list'][number]>;

function ensureLab(): void {
    const db = getDb();
    const lab = LAB_EXPENSE_CATEGORY_NAME.toLowerCase();
    const present = db.expenseCategories.some(
        (row) => row.id === LAB_EXPENSE_CATEGORY_ID || (row.active && row.name.toLowerCase() === lab),
    );
    if (present) return;
    db.expenseCategories.push({ id: LAB_EXPENSE_CATEGORY_ID, name: LAB_EXPENSE_CATEGORY_NAME, active: true });
    save();
}

function categoryById(id: string): ExpenseCategoryRow {
    ensureLab();
    const row = getDb().expenseCategories.find((category) => category.id === id);
    if (!row) throw DemoError.notFound('expense category');
    return row;
}

function assertNameFree(name: string, except?: string): void {
    const taken = getDb().expenseCategories.find(
        (row) => row.active && row.name.toLowerCase() === name.toLowerCase() && row.id !== except,
    );
    if (taken)
        throw new DemoError(ERROR_CODE.DUPLICATE_KEY, 'an expense category already has that name', 409);
}

function assertCategoryUsable(id: string): void {
    if (!categoryById(id).active) {
        throw new DemoError(ERROR_CODE.VALIDATION, 'that expense category was deleted', 422);
    }
}

function shown(row: ExpenseRow): Expense {
    const db = getDb();
    return {
        ...row,
        categoryName: db.expenseCategories.find((category) => category.id === row.categoryId)?.name ?? '',
        branchName: row.branchId
            ? (db.branches.find((branch) => branch.id === row.branchId)?.name ?? null)
            : null,
    };
}

function assertPositive(amount: number): void {
    if (assertAmount(amount) === 0)
        throw new DemoError(ERROR_CODE.INVALID_AMOUNT, 'amount is out of range', 422);
}

function expenseById(id: string): ExpenseRow {
    const row = getDb().expenses.find((expense) => expense.id === id);
    if (!row) throw DemoError.notFound('expense');
    return row;
}

function written(): void {
    save();
    broadcast(WS_EVENT.EXPENSES_UPDATED);
}

export const expenseHandlers = {
    categories(): Category[] {
        ensureLab();
        return [...getDb().expenseCategories].sort(
            (a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name),
        );
    },

    createCategory(input: RouterInput['expense']['createCategory']): Category {
        ensureLab();
        const name = input.name.trim();
        assertNameFree(name);
        const row: ExpenseCategoryRow = { id: uuidv7(), name, active: true };
        getDb().expenseCategories.push(row);
        written();
        return row;
    },

    updateCategory(input: RouterInput['expense']['updateCategory']): Category {
        const { id, ...patch } = input;
        const row = categoryById(id);
        const name = patch.name?.trim();
        if (name !== undefined || patch.active === true) assertNameFree(name ?? row.name, id);
        assignDefined(row, { name, active: patch.active });
        written();
        return row;
    },

    list(input: RouterInput['expense']['list']): Expense[] {
        return getDb()
            .expenses.filter((row) => row.month === input.month)
            .sort(
                (a, b) =>
                    Number(b.active) - Number(a.active) || a.createdAt.getTime() - b.createdAt.getTime(),
            )
            .map(shown);
    },

    create(input: RouterInput['expense']['create']): Expense {
        assertCategoryUsable(input.categoryId);
        assertPositive(input.amount);
        if (input.branchId) branchHandlers.byId(input.branchId);

        const row: ExpenseRow = {
            id: uuidv7(),
            categoryId: input.categoryId,
            month: input.month,
            amount: input.amount,
            branchId: input.branchId ?? null,
            note: input.note?.trim() || null,
            active: true,
            createdAt: new Date(),
        };
        getDb().expenses.push(row);
        written();
        return shown(row);
    },

    update(input: RouterInput['expense']['update']): Expense {
        const { id, branchId, note, ...patch } = input;
        const row = expenseById(id);
        if (patch.categoryId !== undefined && patch.categoryId !== row.categoryId) {
            assertCategoryUsable(patch.categoryId);
        }
        if (patch.amount !== undefined) assertPositive(patch.amount);
        if (branchId) branchHandlers.byId(branchId);

        assignDefined(row, patch);
        if (branchId !== undefined) row.branchId = branchId;
        if (note !== undefined) row.note = note?.trim() || null;
        written();
        return shown(row);
    },
};
