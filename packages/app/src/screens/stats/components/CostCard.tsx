import { Pressable, StyleSheet, View } from 'react-native';
import { AddButton, Chevron } from '../../../components/ui';
import { useT } from '../../../i18n';
import { color, radius, space, Text } from '../../../theme';
import type { StatsFigures } from '../data';
import { categoryLabel } from '../expenses';
import { MoneyValue } from '../MoneyValue';

export type CostCardProps = {
    figures: StatsFigures;
    pointName: string;
    onAdd: () => void;
    onOpen: () => void;
};

export function CostCard({ figures, pointName, onAdd, onOpen }: CostCardProps) {
    const t = useT();

    return (
        <View style={styles.card} testID="stats-costs">
            <View style={styles.head}>
                <Text variant="body" weight="semibold" style={styles.title} numberOfLines={1}>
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

            <View style={styles.lines}>
                <Line label={t('Procedure costs')} amount={figures.procedureCost} />
                {figures.withExpenses
                    ? figures.expenseLines.map((line) => (
                          <Line
                              key={line.categoryId}
                              label={categoryLabel({ id: line.categoryId, name: line.name })}
                              amount={line.amount}
                          />
                      ))
                    : null}
                <View style={styles.rule} />
                <Line label={t('Total')} amount={figures.cost} strong />
            </View>

            {figures.withExpenses ? null : (
                <Text variant="footnote" tone="muted">
                    {t(
                        'Monthly expenses, like the lab bill, are counted in This month, This year and All time.',
                    )}
                </Text>
            )}

            <AddButton label="Add expense" onPress={onAdd} testID="stats-expense-add" />
        </View>
    );
}

function Line({ label, amount, strong = false }: { label: string; amount: number; strong?: boolean }) {
    return (
        <View style={styles.line}>
            <Text
                variant="subhead"
                weight={strong ? 'semibold' : 'regular'}
                tone={strong ? 'ink' : 'ink2'}
                style={styles.label}
                numberOfLines={1}
            >
                {label}
            </Text>
            <MoneyValue
                amount={amount}
                variant="subhead"
                currencyVariant="caption"
                weight={strong ? 'bold' : 'medium'}
                tone={strong ? 'ink' : 'ink2'}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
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
    lines: { gap: space[2] },
    line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] },
    label: { flexShrink: 1 },
    rule: { height: 1, backgroundColor: color.hair },
});
