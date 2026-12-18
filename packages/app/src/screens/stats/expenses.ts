import {
    LAB_EXPENSE_CATEGORY_ID,
    LAB_EXPENSE_CATEGORY_NAME,
    type Locale,
    localizeCopy,
} from '@lustre/shared';
import { getLocale } from '../../i18n/runtime';
import { addMonths, keyParts } from '../day/time';
import type { Period } from './money';
import { MONTHS_LONG } from './stats';

const MONTHLY: readonly Period[] = ['month', 'year', 'all'];

export function countsExpenses(period: Period): boolean {
    return MONTHLY.includes(period);
}

export function monthOf(day: string): string {
    return day.slice(0, 7);
}

export function shiftMonth(month: string, by: number): string {
    return monthOf(addMonths(`${month}-01`, by));
}

export function monthName(month: string, locale: Locale = getLocale()): string {
    const { year, month: index } = keyParts(`${month}-01`);
    return `${localizeCopy(locale, MONTHS_LONG[index - 1] ?? '')} ${year}`;
}

export function categoryLabel(category: { id: string; name: string }, locale: Locale = getLocale()): string {
    const untouched = category.id === LAB_EXPENSE_CATEGORY_ID && category.name === LAB_EXPENSE_CATEGORY_NAME;
    return untouched ? localizeCopy(locale, LAB_EXPENSE_CATEGORY_NAME) : category.name;
}

export function monthTotal(rows: readonly { amount: number; active: boolean }[]): number {
    return rows.reduce((sum, row) => (row.active ? sum + row.amount : sum), 0);
}

// An expense keeps the category it was saved with even once that category is deleted, so only a
// selection the user made in this form moves on.
export function categoryAfterDelete(
    selected: string | null,
    deleted: string,
    saved: string | null,
    next: string | null,
): string | null {
    if (selected !== deleted || deleted === saved) return selected;
    return next;
}
