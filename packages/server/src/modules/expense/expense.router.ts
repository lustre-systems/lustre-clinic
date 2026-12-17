import { router, statsProcedure } from '../../trpc/init.ts';
import {
    createCategoryInput,
    createExpenseInput,
    listExpensesInput,
    updateCategoryInput,
    updateExpenseInput,
} from './expense.schema.ts';
import { expenseService } from './expense.service.ts';

export const expenseRouter = router({
    categories: statsProcedure.query(() => expenseService.categories()),

    createCategory: statsProcedure
        .input(createCategoryInput)
        .mutation(({ input }) => expenseService.createCategory(input.name)),

    updateCategory: statsProcedure
        .input(updateCategoryInput)
        .mutation(({ input }) => expenseService.updateCategory(input)),

    list: statsProcedure.input(listExpensesInput).query(({ input }) => expenseService.list(input.month)),

    create: statsProcedure.input(createExpenseInput).mutation(({ input }) => expenseService.create(input)),

    update: statsProcedure.input(updateExpenseInput).mutation(({ input }) => expenseService.update(input)),
});
