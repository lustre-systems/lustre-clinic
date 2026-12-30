import { Pressable, StyleSheet, View } from 'react-native';
import { Button, Chevron } from '../../../components/ui';
import { useT } from '../../../i18n';
import { color, radius, space, Text } from '../../../theme';
import type { StatsFigures } from '../data';
import { categoryLabel } from '../expenses';
import { MoneyValue } from '../MoneyValue';
import { costSlices } from '../stats';
import { PlusIcon } from './icons';

const EXPENSE_SHADES = [color.due, color.dueLight, color.dueText, color.muted, color.inkFaint] as const;

export type CostCardProps = {
    figures: StatsFigures;
    pointName: string;
    onAdd: () => void;
    onOpen: () => void;
};

export function CostCard({ figures, pointName, onAdd, onOpen }: CostCardProps) {
    const t = useT();
    const slices = costSlices([
        { key: 'procedures', label: t('Procedure costs'), amount: figures.procedureCost },
        ...(figures.withExpenses
            ? figures.expenseLines.map((line) => ({
                  key: line.categoryId,
                  label: categoryLabel({ id: line.categoryId, name: line.name }),
                  amount: line.amount,
              }))
            : []),
    ]);
    const shade = (index: number) =>
        index === 0 ? color.ink2 : (EXPENSE_SHADES[(index - 1) % EXPENSE_SHADES.length] ?? color.muted);
    const split = slices.some((slice) => slice.percent !== null);

    return (
        <View style={styles.card} testID="stats-costs">
            <View style={styles.head}>
                <Text
                    variant="eyebrow"
                    script="sans"
                    weight="bold"
                    tone="muted"
                    style={styles.title}
                    numberOfLines={1}
                >
                    {t('Cost · {period}', { period: pointName })}
                </Text>
                <Pressable
                    accessibilityRole="button"
                    onPress={onOpen}
                    hitSlop={10}
                    style={({ pressed }) => [styles.link, pressed && styles.pressed]}
                    testID="stats-expenses-open"
                >
                    <Text variant="footnote" weight="semibold" tone="accentText">
                        {t('Expenses')}
                    </Text>
                    <Chevron direction="forward" tone="accent" />
                </Pressable>
            </View>

            <MoneyValue
                amount={figures.cost}
                variant="figure"
                currencyVariant="figure"
                testID="stats-cost-total"
            />

            {split ? (
                <View
                    style={styles.bar}
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                >
                    {slices.map((slice, index) =>
                        slice.amount > 0 ? (
                            <View
                                key={slice.key}
                                style={[
                                    styles.segment,
                                    { flex: slice.amount, backgroundColor: shade(index) },
                                ]}
                            />
                        ) : null,
                    )}
                </View>
            ) : null}

            <View>
                {slices.map((slice, index) => (
                    <View key={slice.key} style={[styles.line, index > 0 && styles.divided]}>
                        <View style={[styles.swatch, { backgroundColor: shade(index) }]} />
                        <Text variant="subhead" tone="ink2" style={styles.label} numberOfLines={1}>
                            {slice.label}
                        </Text>
                        <MoneyValue
                            amount={slice.amount}
                            variant="subhead"
                            weight="semibold"
                            showCurrency={false}
                        />
                        <View style={styles.percent}>
                            <Text variant="footnote" tone="muted">
                                {slice.percent === null ? '' : `${slice.percent}%`}
                            </Text>
                        </View>
                    </View>
                ))}
            </View>

            {figures.withExpenses ? null : (
                <Text variant="footnote" tone="muted">
                    {t(
                        'Monthly expenses, like the lab bill, are counted in This month, This year and All time.',
                    )}
                </Text>
            )}

            <Button
                label="Add expense"
                variant="accentSoft"
                size="md"
                icon={<PlusIcon stroke={color.accent} />}
                onPress={onAdd}
                style={styles.add}
                testID="stats-expense-add"
            />
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        flexGrow: 1,
        gap: space[3.5],
        padding: space[4.5],
        borderRadius: radius.xl3,
        borderWidth: 1,
        borderColor: color.line,
        backgroundColor: color.surface,
    },
    head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] },
    title: { flexShrink: 1 },
    link: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
    pressed: { opacity: 0.6 },
    bar: { flexDirection: 'row', height: 10, gap: 2, borderRadius: radius.full, overflow: 'hidden' },
    segment: { height: '100%' },
    line: { flexDirection: 'row', alignItems: 'center', gap: space[2.5], paddingVertical: space[2.5] },
    divided: { borderTopWidth: 1, borderTopColor: color.hair },
    swatch: { width: 10, height: 10, borderRadius: 3 },
    label: { flex: 1, minWidth: 0 },
    percent: { width: 38, alignItems: 'flex-end' },
    add: { alignSelf: 'flex-start' },
});
