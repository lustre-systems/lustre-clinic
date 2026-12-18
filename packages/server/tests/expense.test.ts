import { beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { ERROR_CODE, LAB_EXPENSE_CATEGORY_ID } from '@lustre/shared';
import { branchService } from '../src/modules/branch/branch.service.ts';
import { expenseService } from '../src/modules/expense/expense.service.ts';
import { setupDatabase, sql, truncateAll, uuid } from './helpers/db.ts';
import { expectAppError } from './helpers/factories.ts';

beforeAll(async () => {
    await setupDatabase();
});

beforeEach(async () => {
    await truncateAll();
});

describe('expense categories', () => {
    test('Lab is always there to pick, even on a fresh database', async () => {
        const categories = await expenseService.categories();
        expect(categories).toEqual([{ id: LAB_EXPENSE_CATEGORY_ID, name: 'Lab', active: true }]);
    });

    test('a clinic adds its own, and a name is taken only once', async () => {
        await expenseService.createCategory('Rent');
        await expectAppError(ERROR_CODE.DUPLICATE_KEY, () => expenseService.createCategory('rent'));
        await expectAppError(ERROR_CODE.DUPLICATE_KEY, () => expenseService.createCategory('LAB'));
        expect((await expenseService.categories()).map((row) => row.name)).toEqual(['Lab', 'Rent']);
    });

    test('a deleted category stays on the expenses filed under it but takes no new ones', async () => {
        const rent = await expenseService.createCategory('Rent');
        const old = await expenseService.create({ categoryId: rent.id, month: '2026-01', amount: 500 });
        await expenseService.updateCategory({ id: rent.id, active: false });

        await expectAppError(ERROR_CODE.VALIDATION, () =>
            expenseService.create({ categoryId: rent.id, month: '2026-02', amount: 500 }),
        );
        expect((await expenseService.update({ id: old.id, amount: 600 })).categoryName).toBe('Rent');
        expect((await expenseService.categories()).at(-1)).toMatchObject({ name: 'Rent', active: false });
    });

    test('a deleted category’s name is free to use again, but not twice among live ones', async () => {
        const first = await expenseService.createCategory('Rent');
        await expenseService.updateCategory({ id: first.id, active: false });

        const again = await expenseService.createCategory('rent');
        expect(again.id).not.toBe(first.id);
        await expectAppError(ERROR_CODE.DUPLICATE_KEY, () =>
            expenseService.updateCategory({ id: first.id, active: true }),
        );
        await expectAppError(ERROR_CODE.DUPLICATE_KEY, () => expenseService.createCategory('RENT'));
    });

    test('two live categories with one name are refused by the database too', async () => {
        await expenseService.createCategory('Rent');
        await expect(
            sql`INSERT INTO expense_categories (id, name) VALUES (${uuid()}, 'rent')`,
        ).rejects.toThrow();
    });
});

describe('expenses', () => {
    test('two bills for the same category and month both stay', async () => {
        await expenseService.create({ categoryId: LAB_EXPENSE_CATEGORY_ID, month: '2026-03', amount: 1_000 });
        await expenseService.create({
            categoryId: LAB_EXPENSE_CATEGORY_ID,
            month: '2026-03',
            amount: 2_000,
            note: 'Second lab',
        });

        const rows = await expenseService.list('2026-03');
        expect(rows.map((row) => [row.amount, row.note, row.month, row.categoryName])).toEqual([
            [1_000, null, '2026-03', 'Lab'],
            [2_000, 'Second lab', '2026-03', 'Lab'],
        ]);
        expect(await expenseService.list('2026-04')).toEqual([]);
    });

    test('edits move an expense between months and branches, and back to clinic-wide', async () => {
        const branchId = (await branchService.create({ name: 'Maadi' })).id;
        const bill = await expenseService.create({
            categoryId: LAB_EXPENSE_CATEGORY_ID,
            month: '2026-03',
            amount: 1_000,
            branchId,
        });
        expect(bill.branchName).toBe('Maadi');

        const moved = await expenseService.update({ id: bill.id, month: '2026-02', branchId: null });
        expect(moved).toMatchObject({ month: '2026-02', branchId: null, branchName: null, amount: 1_000 });
        expect(await expenseService.list('2026-03')).toEqual([]);
    });

    test('deactivating keeps the row, listed after the active ones', async () => {
        const first = await expenseService.create({
            categoryId: LAB_EXPENSE_CATEGORY_ID,
            month: '2026-03',
            amount: 1_000,
        });
        await expenseService.create({ categoryId: LAB_EXPENSE_CATEGORY_ID, month: '2026-03', amount: 2_000 });
        await expenseService.update({ id: first.id, active: false });

        const rows = await expenseService.list('2026-03');
        expect(rows.map((row) => [row.amount, row.active])).toEqual([
            [2_000, true],
            [1_000, false],
        ]);
    });

    test('an update with nothing in it changes nothing', async () => {
        const bill = await expenseService.create({
            categoryId: LAB_EXPENSE_CATEGORY_ID,
            month: '2026-03',
            amount: 1_000,
        });
        expect(await expenseService.update({ id: bill.id })).toEqual(bill);
        expect(await expenseService.updateCategory({ id: LAB_EXPENSE_CATEGORY_ID })).toMatchObject({
            name: 'Lab',
        });
    });

    test('refuses a branch or category that does not exist', async () => {
        await expectAppError(ERROR_CODE.NOT_FOUND, () =>
            expenseService.create({ categoryId: uuid(), month: '2026-03', amount: 1_000 }),
        );
        await expectAppError(ERROR_CODE.NOT_FOUND, () =>
            expenseService.create({
                categoryId: LAB_EXPENSE_CATEGORY_ID,
                month: '2026-03',
                amount: 1_000,
                branchId: uuid(),
            }),
        );
    });
});
