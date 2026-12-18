import {
    EXPENSE_MONTH_PATTERN,
    MAX_AMOUNT_PIASTRES,
    MAX_EXPENSE_CATEGORY_NAME,
    MAX_EXPENSE_NOTE,
} from '@lustre/shared';
import { z } from 'zod';

const month = z.string().regex(EXPENSE_MONTH_PATTERN);
const amount = z.number().int().min(1).max(MAX_AMOUNT_PIASTRES);
const categoryName = z.string().trim().min(1).max(MAX_EXPENSE_CATEGORY_NAME);
const note = z
    .string()
    .trim()
    .max(MAX_EXPENSE_NOTE)
    .nullish()
    .transform((value) => value || null);

export const listExpensesInput = z.object({ month });

export const createExpenseInput = z.object({
    categoryId: z.uuid(),
    month,
    amount,
    branchId: z.uuid().nullish(),
    note,
});

export const updateExpenseInput = z.object({
    id: z.uuid(),
    categoryId: z.uuid().optional(),
    month: month.optional(),
    amount: amount.optional(),
    branchId: z.uuid().nullish(),
    note: note.optional(),
    active: z.boolean().optional(),
});

export const createCategoryInput = z.object({ name: categoryName });

export const updateCategoryInput = z.object({
    id: z.uuid(),
    name: categoryName.optional(),
    active: z.boolean().optional(),
});

export type CreateExpenseInput = z.input<typeof createExpenseInput>;
export type UpdateExpenseInput = z.infer<typeof updateExpenseInput>;
export type UpdateCategoryInput = z.infer<typeof updateCategoryInput>;
