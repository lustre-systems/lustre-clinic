import {
    ERROR_CODE,
    LAB_EXPENSE_CATEGORY_ID,
    MAX_AMOUNT_PIASTRES,
    MAX_EXPENSE_CATEGORY_NAME,
    MAX_EXPENSE_NOTE,
    PIASTRES_PER_POUND,
} from '@lustre/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { type RouterOutput, useTRPC } from '../../api';
import { sanitisePounds } from '../../components/domain/money';
import {
    ActionBar,
    Button,
    Callout,
    Card,
    Chevron,
    Chip,
    ConfirmSheet,
    EmptyState,
    IconButton,
    NumericField,
    SectionLabel,
    Select,
    Tag,
    TextField,
    usePendingAction,
    usePullToRefresh,
} from '../../components/ui';
import { useT } from '../../i18n';
import { useBackHandler } from '../../shell/useBackHandler';
import { color, radius, space, Text } from '../../theme';
import { PlusIcon, PowerIcon } from '../settings/components/icons';
import { Pane } from '../settings/components/Pane';
import { ErrorState, SkeletonRows } from '../settings/components/QueryStates';
import { errorText } from '../settings/data/errors';
import { TrashIcon } from './components/icons';
import { categoryAfterDelete, categoryLabel, monthName, monthTotal, shiftMonth } from './expenses';
import { MoneyValue } from './MoneyValue';

export type Expense = RouterOutput['expense']['list'][number];

const CLINIC_WIDE = 'clinic';

const ERRORS = {
    [ERROR_CODE.DUPLICATE_KEY]: 'A category already has that name.',
};

function useExpenseWritten(): () => void {
    const trpc = useTRPC();
    const queryClient = useQueryClient();
    return () => {
        void queryClient.invalidateQueries(trpc.expense.pathFilter());
        void queryClient.invalidateQueries(trpc.stats.pathFilter());
    };
}

function MonthStepper({ month, onChange }: { month: string; onChange: (month: string) => void }) {
    const t = useT();
    return (
        <View style={styles.stepper}>
            <IconButton
                accessibilityLabel={t('Previous month')}
                variant="circle"
                tone="muted"
                icon={<Chevron direction="back" tone="ink" />}
                onPress={() => onChange(shiftMonth(month, -1))}
                testID="expense-month-back"
            />
            <Text variant="headline" style={styles.stepperLabel} numberOfLines={1}>
                {monthName(month)}
            </Text>
            <IconButton
                accessibilityLabel={t('Next month')}
                variant="circle"
                tone="muted"
                icon={<Chevron direction="forward" tone="ink" />}
                onPress={() => onChange(shiftMonth(month, 1))}
                testID="expense-month-forward"
            />
        </View>
    );
}

export type ExpenseListProps = {
    month: string;
    onMonth: (month: string) => void;
    onBack: () => void;
    onEdit: (expense: Expense | null) => void;
};

export function ExpenseList({ month, onMonth, onBack, onEdit }: ExpenseListProps) {
    const trpc = useTRPC();
    const t = useT();
    const list = useQuery(trpc.expense.list.queryOptions({ month }));
    const pull = usePullToRefresh(list.refetch, list.isFetching);

    const active = list.data?.filter((row) => row.active) ?? [];
    const inactive = list.data?.filter((row) => !row.active) ?? [];

    return (
        <Pane
            title="Expenses"
            onBack={onBack}
            pull={pull}
            testID="expenses-pane"
            trailing={
                <IconButton
                    accessibilityLabel="Add expense"
                    variant="filled"
                    tone="ink"
                    icon={<PlusIcon size={13} />}
                    onPress={() => onEdit(null)}
                    testID="expense-add"
                />
            }
        >
            <MonthStepper month={month} onChange={onMonth} />

            {list.isLoading ? <SkeletonRows count={3} /> : null}
            {list.error ? (
                <ErrorState
                    message={errorText(list.error)}
                    onRetry={list.refetch}
                    retrying={list.isFetching}
                />
            ) : null}

            {list.data ? (
                <>
                    {active.length === 0 ? (
                        <EmptyState
                            weight="panel"
                            icon={<PlusIcon size={22} stroke={color.ink2} width={2.2} />}
                            title="No expenses this month"
                            body="Add the lab bill and any other monthly cost, so Stats can take it off the profit."
                            actionLabel="Add expense"
                            onAction={() => onEdit(null)}
                        />
                    ) : (
                        <View style={styles.section}>
                            {active.map((row) => (
                                <ExpenseCard key={row.id} expense={row} onPress={() => onEdit(row)} />
                            ))}
                            <View style={styles.total}>
                                <Text variant="subhead" weight="semibold">
                                    {t('Total')}
                                </Text>
                                <MoneyValue amount={monthTotal(active)} variant="subhead" weight="bold" />
                            </View>
                        </View>
                    )}

                    {inactive.length > 0 ? (
                        <View style={styles.section}>
                            <SectionLabel inset={false}>DEACTIVATED</SectionLabel>
                            {inactive.map((row) => (
                                <ExpenseCard key={row.id} expense={row} onPress={() => onEdit(row)} />
                            ))}
                        </View>
                    ) : null}

                    <Text variant="footnote" tone="muted" style={styles.note}>
                        {t('Expenses count in Stats for This month, This year and All time.')}
                    </Text>
                </>
            ) : null}
        </Pane>
    );
}

function ExpenseCard({ expense, onPress }: { expense: Expense; onPress: () => void }) {
    const t = useT();
    const name = categoryLabel({ id: expense.categoryId, name: expense.categoryName });
    const where = expense.branchName ?? t('Clinic-wide');
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={name}
            onPress={onPress}
            testID={`expense-${expense.id}`}
            style={({ pressed }) => [
                styles.card,
                !expense.active && styles.inactiveCard,
                pressed && styles.pressed,
            ]}
        >
            <View style={styles.cardText}>
                <View style={styles.cardTitle}>
                    <Text variant="headline" tone={expense.active ? 'ink' : 'muted'} numberOfLines={1}>
                        {name}
                    </Text>
                    {expense.active ? null : <Tag tone="muted">OFF</Tag>}
                </View>
                <Text variant="footnote" tone="muted" numberOfLines={1}>
                    {expense.note ? `${where} · ${expense.note}` : where}
                </Text>
            </View>
            <MoneyValue
                amount={expense.amount}
                variant="subhead"
                weight="semibold"
                tone={expense.active ? 'ink' : 'muted'}
            />
            <Chevron direction="forward" tone="muted" />
        </Pressable>
    );
}

export type ExpenseEditorProps = {
    expense: Expense | null;
    month: string;
    onClose: () => void;
    onSaved: () => void;
    onWriting?: (writing: boolean) => void;
};

export function ExpenseEditor({
    expense,
    month: initialMonth,
    onClose,
    onSaved,
    onWriting,
}: ExpenseEditorProps) {
    const t = useT();
    const trpc = useTRPC();
    const written = useExpenseWritten();

    const branches = useQuery(trpc.branch.list.queryOptions({ includeInactive: true }));

    const categories = useQuery(trpc.expense.categories.queryOptions());
    const [categoryId, setCategoryId] = useState<string | null>(expense?.categoryId ?? null);
    const fallback = categories.data ? defaultCategory(categories.data) : null;
    if (categoryId === null && fallback !== null) setCategoryId(fallback);
    const [month, setMonth] = useState(expense?.month ?? initialMonth);
    const shownAmount = expense ? String(Math.round(expense.amount / PIASTRES_PER_POUND)) : '';
    const [amount, setAmount] = useState(shownAmount);
    const [branch, setBranch] = useState(expense?.branchId ?? CLINIC_WIDE);
    const [note, setNote] = useState(expense?.note ?? '');
    const [submitted, setSubmitted] = useState(false);
    const [confirming, setConfirming] = useState(false);

    const create = useMutation(trpc.expense.create.mutationOptions({ onSuccess: written }));
    const update = useMutation(trpc.expense.update.mutationOptions({ onSuccess: written }));
    const write = usePendingAction(async (job: () => Promise<unknown>) => {
        onWriting?.(true);
        try {
            await job();
        } finally {
            onWriting?.(false);
        }
    });

    const piastres =
        expense && amount === shownAmount ? expense.amount : Number(amount || '0') * PIASTRES_PER_POUND;
    const tooLarge = piastres > MAX_AMOUNT_PIASTRES;
    const amountError = !submitted
        ? undefined
        : piastres <= 0
          ? 'Enter the amount.'
          : tooLarge
            ? 'That amount is too large.'
            : undefined;
    const busy = write.pending;
    const saving = busy && !confirming;
    const failure = create.error ?? update.error;

    const activeBranches = (branches.data ?? []).filter((row) => row.active || row.id === branch);
    const branchOptions = [
        { value: CLINIC_WIDE, label: t('Clinic-wide') },
        ...activeBranches.map((row) => ({ value: row.id, label: row.name })),
    ];
    const picksBranch = activeBranches.length > 0;

    function onSave() {
        setSubmitted(true);
        if (piastres <= 0 || tooLarge || !categoryId) return;
        const details = {
            categoryId,
            month,
            amount: piastres,
            branchId: branch === CLINIC_WIDE ? null : branch,
            note: note.trim() || null,
        };
        write.run(async () => {
            if (expense) await update.mutateAsync({ id: expense.id, ...details });
            else await create.mutateAsync(details);
            onSaved();
        });
    }

    function onToggleActive() {
        if (!expense) return;
        write.run(async () => {
            await update.mutateAsync({ id: expense.id, active: !expense.active });
            setConfirming(false);
            onSaved();
        });
    }

    useBackHandler(() => {
        if (!busy) onClose();
        return true;
    });

    return (
        <Pane
            title={expense ? 'Edit expense' : 'Add expense'}
            onBack={busy ? () => {} : onClose}
            testID="expense-editor"
            footer={
                <ActionBar
                    primaryLabel={saving ? 'Saving' : expense ? 'Save expense' : 'Add expense'}
                    onPrimary={onSave}
                    primaryLoading={saving}
                    primaryDisabled={busy || categories.isLoading}
                />
            }
        >
            {categories.error ? (
                <ErrorState
                    message={errorText(categories.error)}
                    onRetry={categories.refetch}
                    retrying={categories.isFetching}
                />
            ) : categories.data && categoryId === null ? (
                <Callout tone="warning">No categories left. Add one below to save this expense.</Callout>
            ) : null}

            {failure ? (
                <Callout tone="warning" title="Not saved">
                    {errorText(failure, ERRORS)}
                </Callout>
            ) : null}

            <CategoryPicker value={categoryId} saved={expense?.categoryId ?? null} onChange={setCategoryId} />

            <View style={styles.section}>
                <SectionLabel inset={false}>MONTH</SectionLabel>
                <Card padded>
                    <MonthStepper month={month} onChange={setMonth} />
                </Card>
            </View>

            <View style={styles.section}>
                <SectionLabel inset={false}>DETAILS</SectionLabel>
                <Card padded style={styles.form}>
                    <NumericField
                        label="Amount"
                        required
                        variant="display"
                        prefix="EGP"
                        value={amount}
                        onChangeText={(next) => setAmount(sanitisePounds(next))}
                        placeholder="0"
                        error={amountError}
                        testID="expense-amount"
                    />
                    {picksBranch ? (
                        <Select
                            label="Branch"
                            hint="Clinic-wide costs stay on their own line and are not split between branches."
                            options={branchOptions}
                            value={branch}
                            onChange={setBranch}
                            testID="expense-branch"
                        />
                    ) : null}
                    <TextField
                        label="Note"
                        value={note}
                        onChangeText={setNote}
                        placeholder="Which lab, what it covered"
                        maxLength={MAX_EXPENSE_NOTE}
                        testID="expense-note"
                    />
                </Card>
            </View>

            {expense ? (
                <View style={styles.section}>
                    <Button
                        label={expense.active ? 'Deactivate expense' : 'Reactivate expense'}
                        variant={expense.active ? 'danger' : 'secondary'}
                        icon={
                            <PowerIcon
                                size={15}
                                stroke={expense.active ? color.danger : color.ink}
                                width={2.2}
                            />
                        }
                        onPress={() => setConfirming(true)}
                        loading={busy && confirming}
                        block
                        testID="expense-toggle"
                    />
                    <Text variant="caption" tone="muted" style={styles.centered}>
                        {t('Expenses are never deleted. A deactivated one stops counting in Stats.')}
                    </Text>
                </View>
            ) : null}

            <ConfirmSheet
                visible={confirming}
                title={expense?.active ? 'Deactivate this expense?' : 'Reactivate this expense?'}
                body={
                    expense?.active
                        ? 'It stops counting in Stats. You can reactivate it from this month’s expenses.'
                        : 'It counts in Stats again.'
                }
                confirmLabel={expense?.active ? 'Deactivate' : 'Reactivate'}
                destructive={expense?.active}
                loading={busy && confirming}
                onConfirm={onToggleActive}
                onCancel={() => setConfirming(false)}
            />
        </Pane>
    );
}

// A clinic file can carry its own Lab under another ID, so fall back to the first active category.
function defaultCategory(rows: readonly { id: string; active: boolean }[]): string | null {
    const active = rows.filter((row) => row.active);
    return (active.find((row) => row.id === LAB_EXPENSE_CATEGORY_ID) ?? active[0])?.id ?? null;
}

function CategoryPicker({
    value,
    saved,
    onChange,
}: {
    value: string | null;
    saved: string | null;
    onChange: (id: string | null) => void;
}) {
    const t = useT();
    const trpc = useTRPC();
    const written = useExpenseWritten();
    const categories = useQuery(trpc.expense.categories.queryOptions());
    const addCategory = useMutation(trpc.expense.createCategory.mutationOptions({ onSuccess: written }));
    const removeCategory = useMutation(trpc.expense.updateCategory.mutationOptions({ onSuccess: written }));
    const write = usePendingAction((job: () => Promise<unknown>) => job());
    const [naming, setNaming] = useState(false);
    const [managing, setManaging] = useState(false);
    const [deleting, setDeleting] = useState<{ id: string; name: string } | null>(null);
    const [newName, setNewName] = useState('');

    const all = categories.data ?? [];
    const live = all.filter((row) => row.active);
    const shown = all.filter((row) => row.active || row.id === value);

    function onDelete() {
        const target = deleting;
        if (!target) return;
        write.run(async () => {
            await removeCategory.mutateAsync({ id: target.id, active: false });
            setDeleting(null);
            const next = live.find((row) => row.id !== target.id);
            onChange(categoryAfterDelete(value, target.id, saved, next?.id ?? null));
        });
    }

    function onAdd() {
        const name = newName.trim();
        if (!name) return;
        write.run(async () => {
            const row = await addCategory.mutateAsync({ name });
            onChange(row.id);
            setNaming(false);
            setNewName('');
        });
    }

    return (
        <View style={styles.section}>
            <SectionLabel
                inset={false}
                action={
                    <Pressable
                        accessibilityRole="button"
                        onPress={() => setManaging(!managing)}
                        hitSlop={10}
                        testID="expense-category-manage"
                    >
                        <Text variant="footnote" weight="semibold" tone="accentText">
                            {t(managing ? 'Done' : 'Edit')}
                        </Text>
                    </Pressable>
                }
            >
                CATEGORY
            </SectionLabel>
            {managing ? (
                <Card padded style={styles.form}>
                    {live.map((row) => (
                        <View key={row.id} style={styles.categoryRow}>
                            <Text variant="body" style={styles.categoryName} numberOfLines={1}>
                                {categoryLabel(row)}
                            </Text>
                            <IconButton
                                accessibilityLabel={t('Delete {name}', { name: categoryLabel(row) })}
                                variant="square"
                                tone="muted"
                                icon={<TrashIcon stroke={color.danger} />}
                                onPress={() => setDeleting({ id: row.id, name: categoryLabel(row) })}
                                disabled={write.pending}
                                testID={`expense-category-delete-${row.id}`}
                            />
                        </View>
                    ))}
                    <Text variant="footnote" tone="muted">
                        {t('Deleting a category keeps it on the expenses already filed under it.')}
                    </Text>
                    {removeCategory.error ? (
                        <Text variant="footnote" tone="danger">
                            {errorText(removeCategory.error, ERRORS)}
                        </Text>
                    ) : null}
                </Card>
            ) : null}
            <ConfirmSheet
                visible={deleting !== null}
                title="Delete this category?"
                body="It leaves the category list. Expenses already filed under it keep it and still count in Stats."
                confirmLabel="Delete"
                destructive
                loading={write.pending}
                onConfirm={onDelete}
                onCancel={() => setDeleting(null)}
            />
            <View style={styles.chips}>
                {shown.map((row) => (
                    <Chip
                        key={row.id}
                        label={categoryLabel(row)}
                        selected={row.id === value}
                        onPress={() => onChange(row.id)}
                        testID={`expense-category-${row.id}`}
                    />
                ))}
                <Chip
                    label={t('New category')}
                    variant="new"
                    selected={naming}
                    onPress={() => setNaming(!naming)}
                    testID="expense-category-new"
                />
            </View>
            {naming ? (
                <Card padded style={styles.form}>
                    <TextField
                        label="Category name"
                        value={newName}
                        onChangeText={setNewName}
                        placeholder="Rent"
                        maxLength={MAX_EXPENSE_CATEGORY_NAME}
                        autoCapitalize="words"
                        error={addCategory.error ? errorText(addCategory.error, ERRORS) : undefined}
                        testID="expense-category-name"
                    />
                    <Button
                        label="Add category"
                        variant="secondary"
                        onPress={onAdd}
                        loading={write.pending}
                        disabled={write.pending || newName.trim() === ''}
                        block
                        testID="expense-category-add"
                    />
                </Card>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    section: { gap: space[2] },
    stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] },
    stepperLabel: { flex: 1, textAlign: 'center' },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
    categoryRow: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
    categoryName: { flex: 1, minWidth: 0 },
    form: { gap: space[4] },
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        padding: space[3.5],
        borderRadius: radius.xl,
        borderWidth: 1,
        borderColor: color.line,
        backgroundColor: color.surface,
    },
    inactiveCard: {
        borderStyle: 'dashed',
        borderColor: color.outline,
        backgroundColor: color.transparent,
    },
    pressed: { backgroundColor: color.surface2 },
    cardText: { flex: 1, minWidth: 0, gap: space[0.5] },
    cardTitle: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
    total: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: space[3.5],
        paddingTop: space[1],
    },
    note: { paddingHorizontal: space[0.5] },
    centered: { textAlign: 'center' },
});
