import { PAYMENT_METHODS, type PaymentMethod } from '@lustre/shared';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { formatMoney, MethodIcon } from '../../../components/domain';
import {
    Button,
    Callout,
    Chevron,
    duration,
    Sheet,
    selectAllOnFocus,
    useKeyboardHeight,
} from '../../../components/ui';
import { DrawnMark, playCue, StatusToast, useToast } from '../../../feedback';
import { useIsRTL, useT } from '../../../i18n';
import { useHideTabs } from '../../../shell/tabsHidden';
import { useUnsaved } from '../../../shell/unsaved';
import { border, color, font, radius, size, space, Text, type } from '../../../theme';
import { type Appointment, api, closeVisit, useLocalMutation, useLocalQuery } from '../data';
import { describeError } from '../errors';
import {
    alreadyPaidBy,
    amountDue,
    discountPercent,
    formatAmount,
    type PricedVisit,
    paidBy,
    paidEntry,
    procedureDiscount,
    quickAmounts,
    typedEntry,
} from '../money';
import { dateKey, dayOfMonth, formatLongDate, monthShort } from '../time';
import { CheckIcon } from './icons';

export type VisitPaymentScreenProps = {
    appointment: Appointment;
    visit: PricedVisit;
    correcting?: boolean;
    onBack: () => void;
    onClosed: (message: string) => void;
    onWritingChange?: (writing: boolean) => void;
};

const METHOD_LABEL: Record<PaymentMethod, string> = {
    cash: 'Cash',
    visa: 'Card',
    instapay: 'Instapay',
    other: 'Other',
};

export function VisitPaymentScreen({
    appointment,
    visit,
    correcting: asked = false,
    onBack,
    onClosed,
    onWritingChange,
}: VisitPaymentScreenProps) {
    const t = useT();
    const isRTL = useIsRTL();
    const keyboard = useKeyboardHeight();
    const withheld = visit.paidTotal === null;
    const correcting = asked && !withheld;
    const collected = visit.paidTotal ?? 0;
    const charged = visit.chargedTotal;
    const catalogue = useLocalQuery('procedure-tree', api.procedureTree);
    const defaults = useMemo(() => {
        const map = new Map<string, number>();
        for (const category of catalogue.data ?? []) {
            map.set(category.id, category.defaultPrice);
            for (const child of category.children) map.set(child.id, child.defaultPrice);
        }
        return map;
    }, [catalogue.data]);
    const discount = useMemo(
        () => procedureDiscount(visit.procedures, defaults),
        [visit.procedures, defaults],
    );
    const lineDiscount = (line: PricedVisit['procedures'][number]) =>
        discountPercent(defaults.get(line.procedureId) ?? 0, line.unitPrice);
    const due = withheld ? (visit.completedAt ? 0 : charged) : amountDue(charged, collected);
    const ceiling = correcting ? charged : due;

    const [entry, setEntry] = useState(() => paidEntry(correcting ? Math.min(collected, ceiling) : due));
    const held = useMemo(
        () => (correcting ? paidBy(visit.payments ?? []) : []),
        [correcting, visit.payments],
    );
    const [method, setMethod] = useState<PaymentMethod>(() => held[0]?.method ?? 'cash');
    const [methodNote, setMethodNote] = useState(() => held[0]?.methodNote ?? '');
    const [picked, setPicked] = useState(false);
    const [showProcedures, setShowProcedures] = useState(false);
    const { toast, showToast, hideToast } = useToast();
    const [done, setDone] = useState<Done | null>(null);

    function finish(result: Done) {
        setDone(result);
        playCue(result.tone === 'settled' ? 'settled' : 'done');
    }

    const checkOut = useLocalMutation(closeVisit);
    const setPaidTotal = useLocalMutation(api.setPaid);
    const setPaidMethod = useLocalMutation(api.setPaidMethod);
    const writing = checkOut.pending || setPaidTotal.pending || setPaidMethod.pending;

    useHideTabs();
    useUnsaved([entry.piastres, method, methodNote, done !== null], { busy: writing });

    const paidPiastres = entry.piastres;
    const remaining = Math.max(ceiling - paidPiastres, 0);
    const settled = remaining === 0;
    const nothing = paidPiastres === 0;

    const quick = quickAmounts(ceiling);
    const base = correcting ? collected : 0;
    const moving = paidPiastres - base;
    const moves = moving !== 0;
    const restatable = correcting && !moves && held.length > 0;
    const restating = restatable && picked && !alreadyPaidBy(held, method, methodNote);
    const noteMissing = (moves || restating) && method === 'other' && methodNote.trim() === '';

    function setPaidClamped(typed: string) {
        const next = typedEntry(typed, ceiling);
        setEntry(next.entry);
        if (next.capped) {
            showToast(
                t(
                    correcting
                        ? 'They cannot have paid more than the visit charges'
                        : 'They cannot pay more than the amount due',
                ),
                'note',
            );
        }
    }

    function choose(piastres: number) {
        setEntry(paidEntry(piastres));
    }

    function methodText(): string {
        if (method !== 'other') return t(METHOD_LABEL[method]).toLowerCase();
        return methodNote.trim() ? methodNote.trim().toLowerCase() : t('other method').toLowerCase();
    }

    function confirm() {
        if (writing) return;
        onWritingChange?.(true);
        if (!correcting) {
            close(paidPiastres);
            return;
        }

        if (restating) {
            setPaidMethod.mutate(
                { visitId: visit.id, method, methodNote: method === 'other' ? methodNote.trim() : null },
                { onSuccess: () => close(0), onError: () => onWritingChange?.(false) },
            );
            return;
        }

        setPaidTotal.mutate(
            {
                visitId: visit.id,
                paidTotal: paidPiastres,
                method,
                methodNote: method === 'other' ? methodNote.trim() : null,
            },
            { onSuccess: () => close(0), onError: () => onWritingChange?.(false) },
        );
    }

    function close(paying: number) {
        checkOut.mutate(
            {
                visitId: visit.id,
                closed: visit.completedAt !== null,
                chargedTotal: charged,
                paidTotal: paying,
                method,
                methodNote: method === 'other' ? methodNote.trim() : null,
            },
            {
                onError: () => onWritingChange?.(false),
                onSuccess: (closed) => {
                    onWritingChange?.(false);
                    const balance = closed.balance;
                    if (balance === null) {
                        finish({
                            tone: nothing ? 'none' : 'settled',
                            title: t('Visit closed'),
                            message: nothing
                                ? t('No payment recorded here.')
                                : t('{amount} {method} recorded.', {
                                      amount: formatMoney(paidPiastres),
                                      method: methodText(),
                                  }),
                            toast: nothing
                                ? t('Checked out')
                                : t('Checked out · {amount} recorded', { amount: formatMoney(paidPiastres) }),
                        });
                        return;
                    }
                    if (correcting) {
                        finish({
                            tone: balance > 0 ? 'owing' : 'settled',
                            title: t('Visit updated'),
                            message:
                                balance > 0
                                    ? t('{amount} paid — {balance} still owed on this visit.', {
                                          amount: formatMoney(paidPiastres),
                                          balance: formatMoney(balance),
                                      })
                                    : t('{amount} paid. Nothing left on this visit.', {
                                          amount: formatMoney(paidPiastres),
                                      }),
                            toast:
                                balance > 0
                                    ? t('Visit updated · {balance} outstanding', {
                                          balance: formatMoney(balance),
                                      })
                                    : t('Visit updated · settled in full'),
                        });
                        return;
                    }
                    if (nothing) {
                        finish({
                            tone: 'none',
                            title: t('Visit closed'),
                            message: t('No payment recorded — {balance} outstanding on this visit.', {
                                balance: formatMoney(balance),
                            }),
                            toast: t('Checked out · {balance} outstanding', {
                                balance: formatMoney(balance),
                            }),
                        });
                        return;
                    }
                    if (balance > 0) {
                        finish({
                            tone: 'owing',
                            title: t('Visit closed'),
                            message: t('{amount} {method} — {balance} still owed on this visit.', {
                                amount: formatMoney(paidPiastres),
                                method: methodText(),
                                balance: formatMoney(balance),
                            }),
                            toast: t('Checked out · {balance} outstanding', {
                                balance: formatMoney(balance),
                            }),
                        });
                        return;
                    }
                    finish({
                        tone: 'settled',
                        title: t('Paid in full'),
                        message: t('{amount} {method}. Nothing left on this visit.', {
                            amount: formatMoney(due),
                            method: methodText(),
                        }),
                        toast: t('Checked out · settled in full'),
                    });
                },
            },
        );
    }

    const confirmLabel = withheld
        ? nothing
            ? t('Close visit without payment')
            : t('Confirm & close visit')
        : correcting
          ? settled
              ? t('Save & close visit')
              : t('Save — {balance} still owed', { balance: formatMoney(remaining) })
          : nothing
            ? t('Close visit without payment')
            : settled
              ? t('Confirm & close visit')
              : t('Confirm — {balance} still owed', { balance: formatMoney(remaining) });

    const methodHint = !moves
        ? restating
            ? t('The {amount} already paid will be recorded as {method}.', {
                  amount: formatMoney(collected),
                  method: methodText(),
              })
            : restatable && held.length > 1
              ? t('Paid more than one way. Pick one to record all of it that way.')
              : restatable
                ? t('Paid by {method}. Pick another to change how it was paid.', { method: methodText() })
                : correcting
                  ? t('Unchanged — no money moves either way.')
                  : t('Nothing collected — the full amount stays on this visit.')
        : moving < 0
          ? t('{amount} given back. What stays paid keeps how it was paid.', {
                amount: formatMoney(-moving),
            })
          : correcting && collected > 0
            ? t('{amount} collected now. The {collected} already on this visit keeps how it was paid.', {
                  amount: formatMoney(moving),
                  collected: formatMoney(collected),
              })
            : '';

    const writeError = setPaidTotal.error ?? setPaidMethod.error ?? checkOut.error;
    const failure = writeError ? describeError(writeError, 'check-out') : null;
    const day = dateKey(appointment.startsAt);

    return (
        <View style={styles.screen} testID="visit-payment-screen">
            <View style={styles.topbar}>
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('Back to the visit')}
                    disabled={writing}
                    onPress={onBack}
                    style={({ pressed }) => [styles.back, pressed && styles.backPressed]}
                >
                    <Chevron direction="back" size={10} tone="ink" />
                </Pressable>
                <Text variant="eyebrow" tone="muted">
                    {t('PAYMENT')}
                </Text>
            </View>

            <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.body}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                showsVerticalScrollIndicator={false}
            >
                <View style={styles.identity}>
                    <View style={styles.tile}>
                        <Text variant="title3" script="sans" weight="semibold" tone="inverse">
                            {dayOfMonth(day)}
                        </Text>
                        <Text variant="tag" tone="inverse" style={styles.tileMonth}>
                            {monthShort(day).toUpperCase()}
                        </Text>
                    </View>

                    <View style={styles.who}>
                        <Text variant="title2" weight="bold" numberOfLines={2}>
                            {appointment.patient.name}
                        </Text>
                        <Text variant="subhead" tone="muted">
                            {formatLongDate(day)}
                        </Text>
                    </View>
                </View>

                <View style={styles.dueCard}>
                    <Text variant="eyebrow" tone="muted">
                        {t(correcting ? 'TOTAL CHARGED' : 'AMOUNT DUE')}
                    </Text>
                    <View style={styles.figure}>
                        <Text variant="footnote" weight="bold" tone="muted">
                            {t('EGP')}
                        </Text>
                        {discount ? (
                            <Text
                                variant="headline"
                                script="mono"
                                tone="muted"
                                style={styles.struck}
                                accessibilityLabel={t('Usually {amount}', {
                                    amount: formatMoney(ceiling + discount.off),
                                })}
                            >
                                {formatAmount(ceiling + discount.off)}
                            </Text>
                        ) : null}
                        <Text variant="display" script="mono">
                            {formatAmount(ceiling)}
                        </Text>
                        {discount ? (
                            <View style={styles.percentOff} testID="visit-payment-discount">
                                <Text
                                    variant="footnote"
                                    weight="bold"
                                    script="mono"
                                    style={styles.percentOffText}
                                >
                                    {t('-{percent}%', {
                                        percent:
                                            discountPercent(ceiling + discount.off, ceiling) ??
                                            discount.percent,
                                    })}
                                </Text>
                            </View>
                        ) : null}
                    </View>

                    <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ expanded: showProcedures }}
                        onPress={() => setShowProcedures((current) => !current)}
                        style={styles.procToggle}
                        testID="visit-payment-procedures"
                    >
                        <Text
                            variant="footnote"
                            weight="medium"
                            tone={showProcedures ? 'ink2' : 'muted'}
                            style={styles.grow}
                        >
                            {t(visit.procedures.length === 1 ? '{count} procedure' : '{count} procedures', {
                                count: visit.procedures.length,
                            })}
                        </Text>
                        <Chevron direction={showProcedures ? 'up' : 'down'} size={8} tone="muted" />
                    </Pressable>

                    {showProcedures ? (
                        <View style={styles.procList}>
                            {visit.procedures.map((line, index) => (
                                <View key={line.id} style={[styles.procRow, index > 0 && styles.procDivided]}>
                                    <View style={styles.toothBadge}>
                                        <Text variant="footnote" weight="bold">
                                            {line.tooth ?? '—'}
                                        </Text>
                                        <Text variant="tag" tone="muted" style={styles.toothCaption}>
                                            {t('TOOTH')}
                                        </Text>
                                    </View>

                                    <View style={styles.grow}>
                                        <Text variant="callout" weight="semibold">
                                            {line.quantity > 1
                                                ? `${line.name} × ${line.quantity}`
                                                : line.name}
                                        </Text>
                                    </View>

                                    {lineDiscount(line) !== null ? (
                                        <Text
                                            variant="footnote"
                                            script="mono"
                                            tone="muted"
                                            style={styles.struck}
                                            accessibilityLabel={t('Usually {amount}', {
                                                amount: formatMoney(
                                                    (defaults.get(line.procedureId) ?? 0) * line.quantity,
                                                ),
                                            })}
                                        >
                                            {formatAmount(
                                                (defaults.get(line.procedureId) ?? 0) * line.quantity,
                                            )}
                                        </Text>
                                    ) : null}
                                    <Text variant="callout" script="mono" weight="semibold">
                                        {formatAmount(line.lineTotal)}
                                    </Text>
                                    {lineDiscount(line) !== null ? (
                                        <View style={[styles.percentOff, styles.percentOffSmall]}>
                                            <Text
                                                variant="tag"
                                                weight="bold"
                                                script="mono"
                                                style={styles.percentOffText}
                                            >
                                                {t('-{percent}%', { percent: lineDiscount(line) ?? 0 })}
                                            </Text>
                                        </View>
                                    ) : null}
                                </View>
                            ))}
                        </View>
                    ) : null}
                </View>

                <Text variant="eyebrow" tone="muted" style={styles.secLabel}>
                    {t(correcting ? 'TOTAL PAID' : 'AMOUNT PAID')}
                </Text>
                <View style={styles.paidField}>
                    <Text variant="footnote" weight="bold" tone="muted">
                        {t('EGP')}
                    </Text>
                    <TextInput
                        value={entry.text}
                        onChangeText={setPaidClamped}
                        keyboardType="decimal-pad"
                        accessibilityLabel={t('Amount paid')}
                        onFocus={selectAllOnFocus}
                        style={[styles.paidInput, { textAlign: isRTL ? 'left' : 'right' }]}
                        testID="visit-payment-amount"
                    />
                </View>

                {correcting ? (
                    <Text variant="footnote" tone="muted" style={styles.hint}>
                        {t('Everything paid on this visit, not a payment on top of it.')}
                    </Text>
                ) : null}

                <View style={styles.quick}>
                    <QuickChip
                        label="Full"
                        selected={paidPiastres === quick.full && quick.full > 0}
                        onPress={() => choose(quick.full)}
                    />
                    <QuickChip
                        label="Half"
                        selected={paidPiastres === quick.half && quick.half > 0}
                        onPress={() => choose(quick.half)}
                    />
                    <QuickChip
                        label="Nothing"
                        selected={paidPiastres === quick.nothing}
                        onPress={() => choose(quick.nothing)}
                    />
                </View>

                <View
                    style={moves || restatable ? undefined : styles.methodsOff}
                    pointerEvents={moves || restatable ? 'auto' : 'none'}
                >
                    <Text variant="eyebrow" tone="muted" style={styles.secLabel}>
                        {t(moving < 0 ? 'GIVEN BACK BY' : 'PAID BY')}
                    </Text>
                    <View style={styles.methods}>
                        {PAYMENT_METHODS.map((option) => {
                            const on = method === option;

                            return (
                                <Pressable
                                    key={option}
                                    accessibilityRole="button"
                                    accessibilityState={{ selected: on }}
                                    onPress={() => {
                                        setMethod(option);
                                        setPicked(true);
                                    }}
                                    style={({ pressed }) => [
                                        styles.method,
                                        on && styles.methodOn,
                                        pressed && styles.pressed,
                                    ]}
                                >
                                    <MethodIcon
                                        method={option}
                                        size={20}
                                        stroke={on ? color.ink : color.ink2}
                                    />
                                    <Text variant="callout" weight="medium">
                                        {t(METHOD_LABEL[option])}
                                    </Text>
                                </Pressable>
                            );
                        })}
                    </View>

                    {method === 'other' && (moves || restatable) ? (
                        <View style={styles.otherWrap}>
                            <TextInput
                                value={methodNote}
                                onChangeText={(note) => {
                                    setMethodNote(note);
                                    setPicked(true);
                                }}
                                placeholder={t('How was it paid?')}
                                placeholderTextColor={color.muted}
                                accessibilityLabel={t('Other payment method')}
                                style={[styles.otherInput, noteMissing && styles.otherInputMissing]}
                            />
                        </View>
                    ) : null}
                </View>

                {methodHint ? (
                    <Text variant="footnote" tone="muted" style={styles.methodNote}>
                        {methodHint}
                    </Text>
                ) : null}

                {withheld ? null : (
                    <View style={styles.strip}>
                        {settled ? (
                            <CheckIcon size={15} stroke={color.success} width={3} />
                        ) : (
                            <View style={styles.stripDot} />
                        )}
                        <Text variant="subhead" tone="muted">
                            {t(settled ? 'Settled — nothing owed' : 'Remaining balance')}
                        </Text>
                        <Text
                            variant="headline"
                            script="mono"
                            weight="bold"
                            tone={settled ? 'success' : 'due'}
                            style={styles.stripAmount}
                        >
                            {formatMoney(remaining)}
                        </Text>
                    </View>
                )}
            </ScrollView>

            {failure ? (
                <View style={styles.notice}>
                    <Callout tone="warning" title={failure.title}>
                        {failure.body ?? ''}
                    </Callout>
                </View>
            ) : null}

            <View style={[styles.bar, { paddingBottom: Math.max(space[4], keyboard) }]}>
                <Button
                    label={confirmLabel}
                    block
                    loading={writing}
                    disabled={noteMissing}
                    onPress={confirm}
                    writes="payment"
                    testID="visit-payment-confirm"
                />
            </View>

            <Sheet
                visible={done !== null}
                onClose={() => done && onClosed(done.toast)}
                dismissable={false}
                testID="visit-closed-sheet"
                footer={
                    <Button
                        label="Back to day view"
                        block
                        onPress={() => done && onClosed(done.toast)}
                        testID="visit-payment-back-to-day"
                    />
                }
            >
                <View style={styles.doneBody}>
                    {done ? (
                        <DrawnMark
                            shape="check"
                            size={RING_SIZE}
                            stroke={RING[done.tone].stroke}
                            fill={RING[done.tone].fill}
                            delay={duration.sheet / 2}
                            style={styles.doneRing}
                        />
                    ) : null}
                    <Text variant="title2" weight="bold">
                        {done?.title ?? ''}
                    </Text>
                    <Text variant="callout" tone="muted" style={styles.doneMessage}>
                        {done?.message ?? ''}
                    </Text>
                </View>
            </Sheet>

            <StatusToast toast={toast} onDismiss={hideToast} />
        </View>
    );
}

type DoneTone = 'settled' | 'owing' | 'none';

type Done = { tone: DoneTone; title: string; message: string; toast: string };

function QuickChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
    const t = useT();

    return (
        <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={onPress}
            style={({ pressed }) => [
                styles.quickChip,
                selected && styles.quickChipOn,
                pressed && styles.pressed,
            ]}
        >
            <Text variant="subhead" weight="semibold" tone={selected ? 'inverse' : 'ink2'}>
                {t(label)}
            </Text>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: color.canvas },

    topbar: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[2.5],
        paddingHorizontal: space[4],
        paddingTop: space[1.5],
        paddingBottom: space[0.5],
    },
    back: {
        width: 34,
        height: 34,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radius.full,
        borderWidth: border.hair,
        borderColor: color.line,
        backgroundColor: color.surface,
    },
    backPressed: { backgroundColor: color.surface2 },

    scroll: { flex: 1 },
    body: { paddingBottom: space[8] },

    identity: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: space[3.5],
        paddingHorizontal: size.gutter,
        paddingTop: space[3.5],
        paddingBottom: space[4],
    },
    tile: {
        width: 56,
        height: 56,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radius.xl2,
        backgroundColor: color.ink,
    },
    tileMonth: { opacity: 0.62 },
    who: { flex: 1, minWidth: 0, gap: space[1] },

    dueCard: {
        marginHorizontal: size.gutter,
        paddingTop: space[4],
        paddingHorizontal: space[4],
        paddingBottom: space[1.5],
        borderRadius: radius.xl2,
        backgroundColor: color.surface2,
        overflow: 'hidden',
    },
    figure: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'baseline',
        gap: space[1.5],
        marginTop: space[2],
    },
    struck: { textDecorationLine: 'line-through' },
    percentOff: {
        alignSelf: 'center',
        paddingHorizontal: space[2.5],
        paddingVertical: space[1],
        borderRadius: radius.full,
        backgroundColor: color.accent,
    },
    percentOffText: { color: color.inverse },
    percentOffSmall: { paddingHorizontal: space[1.5], paddingVertical: space[0.5] },
    procToggle: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[1.5],
        minHeight: size.row,
        marginTop: space[2.5],
        marginHorizontal: -space[4],
        paddingHorizontal: space[4],
        borderTopWidth: border.hair,
        borderTopColor: color.line,
    },
    procList: { paddingTop: space[0.5], paddingBottom: space[3] },
    procRow: { flexDirection: 'row', alignItems: 'center', gap: space[2.5], paddingVertical: space[2] },
    procDivided: { borderTopWidth: border.hair, borderTopColor: color.line },
    toothBadge: {
        width: 42,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 1,
        paddingVertical: space[1],
        borderRadius: radius.md,
        borderWidth: border.hair,
        borderColor: color.line,
        backgroundColor: color.surface,
    },
    toothCaption: { fontSize: 7.5, letterSpacing: 0.9 },
    grow: { flex: 1, minWidth: 0 },

    secLabel: { marginTop: space[6], marginBottom: space[2], marginHorizontal: size.gutter },

    paidField: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[2.5],
        height: 62,
        marginHorizontal: size.gutter,
        paddingHorizontal: space[4],
        borderRadius: radius.xl,
        borderWidth: border.hair,
        borderColor: color.line,
        backgroundColor: color.surface,
    },
    paidInput: {
        flex: 1,
        minWidth: 0,
        padding: 0,
        color: color.ink,
        ...type.figure,
        fontFamily: font.mono.medium,
    },

    quick: {
        flexDirection: 'row',
        gap: space[2],
        marginTop: space[2.5],
        marginHorizontal: size.gutter,
    },
    quickChip: {
        flex: 1,
        minHeight: size.row,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radius.md,
        borderWidth: border.hair,
        borderColor: color.line,
        backgroundColor: color.surface,
    },
    quickChipOn: { borderColor: color.ink, backgroundColor: color.ink },

    methodsOff: { opacity: 0.4 },
    methods: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: space[2],
        marginHorizontal: size.gutter,
    },
    method: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[2.5],
        flexBasis: '48%',
        flexGrow: 1,
        minHeight: 56,
        paddingHorizontal: space[3.5],
        borderRadius: radius.lg,
        borderWidth: border.hair,
        borderColor: color.line,
        backgroundColor: color.surface,
    },
    methodOn: { borderColor: color.ink, borderWidth: border.thick, backgroundColor: color.surface2 },

    otherWrap: { marginTop: space[2], marginHorizontal: size.gutter },
    otherInput: {
        minHeight: size.row,
        paddingHorizontal: space[3.5],
        paddingVertical: space[2],
        borderRadius: radius.md,
        borderWidth: border.hair,
        borderColor: color.line,
        backgroundColor: color.surface,
        color: color.ink,
        ...type.callout,
        fontFamily: font.sans.regular,
    },
    otherInputMissing: { borderColor: color.due },

    methodNote: { marginTop: space[2], marginHorizontal: size.gutter },
    hint: { marginTop: space[2], marginHorizontal: size.gutter },

    strip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[2.5],
        marginTop: space[6],
        marginHorizontal: size.gutter,
        paddingVertical: space[3.5],
        borderTopWidth: border.hair,
        borderTopColor: color.hair,
        borderBottomWidth: border.hair,
        borderBottomColor: color.hair,
    },
    stripDot: { width: 7, height: 7, borderRadius: radius.full, backgroundColor: color.due },
    stripAmount: { marginStart: 'auto' },

    doneBody: { alignItems: 'center', gap: space[1.5], paddingTop: space[3] },
    doneRing: { marginBottom: space[2.5] },
    doneMessage: { textAlign: 'center', maxWidth: 260, marginBottom: space[2] },

    notice: { paddingHorizontal: size.gutter, paddingBottom: space[2] },
    bar: {
        paddingHorizontal: size.gutter,
        paddingTop: space[3.5],
        backgroundColor: color.canvas,
    },
    pressed: { opacity: 0.72 },
});

const RING_SIZE = 60;

const RING: Record<DoneTone, { stroke: string; fill: string }> = {
    settled: { stroke: color.success, fill: color.successSoft },
    owing: { stroke: color.due, fill: color.dueSoft },
    none: { stroke: color.muted, fill: color.surface2 },
};
