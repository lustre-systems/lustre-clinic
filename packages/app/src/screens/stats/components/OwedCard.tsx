import { Pressable, StyleSheet, View } from 'react-native';
import { Chevron } from '../../../components/ui';
import { useT } from '../../../i18n';
import { border, color, radius, space, Text } from '../../../theme';
import { dateKey, formatDate } from '../../day/time';
import type { OutstandingReport } from '../data';
import { MoneyValue } from '../MoneyValue';

const SHOWN = 4;

export type OwedCardProps = {
    report: OutstandingReport;
    onOpenRecord?: (patientId: string) => void;
};

/** Who owes the clinic, the most first. Not tied to the period: it is what is owed today. */
export function OwedCard({ report, onOpenRecord }: OwedCardProps) {
    const t = useT();
    const more = report.patients.length - SHOWN;
    return (
        <View style={styles.card} testID="stats-owed">
            <View style={styles.head}>
                <Text variant="eyebrow" script="sans" weight="bold" tone="muted">
                    {t('Still owed · right now')}
                </Text>
                <MoneyValue
                    amount={report.total}
                    variant="figure"
                    currencyVariant="figure"
                    tone={report.total > 0 ? 'dueText' : 'ink'}
                />
            </View>
            {report.patients.length === 0 ? (
                <Text variant="subhead" tone="muted">
                    {t('Nobody owes the clinic anything.')}
                </Text>
            ) : (
                <View>
                    {report.patients.slice(0, SHOWN).map((patient, index) => (
                        <Pressable
                            key={patient.patientId}
                            accessibilityRole="button"
                            accessibilityLabel={t("Open {name}'s record", { name: patient.name })}
                            disabled={!onOpenRecord}
                            onPress={() => onOpenRecord?.(patient.patientId)}
                            style={({ pressed }) => [
                                styles.row,
                                index > 0 && styles.divided,
                                pressed && styles.pressed,
                            ]}
                            testID={`stats-owed-${index}`}
                        >
                            <View style={styles.who}>
                                <Text variant="callout" weight="semibold" numberOfLines={1}>
                                    {patient.name}
                                </Text>
                                <Text variant="footnote" tone="muted" numberOfLines={1}>
                                    {t('since {date}', { date: formatDate(dateKey(patient.oldestUnpaidAt)) })}
                                </Text>
                            </View>
                            <MoneyValue
                                amount={patient.balance}
                                variant="callout"
                                weight="semibold"
                                showCurrency={false}
                            />
                            <Chevron direction="forward" size={7} tone="muted" />
                        </Pressable>
                    ))}
                    {more > 0 ? (
                        <Text variant="footnote" tone="muted" style={styles.more}>
                            {t('and {count} more', { count: more })}
                        </Text>
                    ) : null}
                </View>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        flexGrow: 1,
        gap: space[3],
        padding: space[4.5],
        borderRadius: radius.xl3,
        borderWidth: border.hair,
        borderColor: color.line,
        backgroundColor: color.surface,
    },
    head: { gap: space[1.5] },
    row: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingVertical: space[2.5] },
    divided: { borderTopWidth: border.hair, borderTopColor: color.hair },
    who: { flex: 1, minWidth: 0 },
    more: { paddingTop: space[2] },
    pressed: { opacity: 0.6 },
});
