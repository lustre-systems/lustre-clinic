import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {
    Button,
    Chevron,
    ConfirmSheet,
    IconButton,
    PopoverMenu,
    SegmentedControl,
} from '../../../components/ui';
import { playCue, StatusToast, useToast } from '../../../feedback';
import { useT } from '../../../i18n';
import { getLocale } from '../../../i18n/runtime';
import { useHideTabs } from '../../../shell/tabsHidden';
import { border, color, radius, size, space, Text } from '../../../theme';
import {
    type Appointment,
    api,
    useGeneralClinic,
    useLocalMutation,
    type Visit,
    type VisitPayment,
} from '../data';
import { describeError } from '../errors';
import { formatAmount, formatMoney } from '../money';
import { chargeableTotal, checkupIsWaived, toothGroupsOf, toothPosition } from '../procedures';
import { dateKey, dayOfMonth, formatLongDate, formatTime12, monthShort } from '../time';
import { MoreIcon, TrashIcon } from './icons';
import { VisitStatusChip } from './VisitStatusChip';

export type VisitViewScreenProps = {
    appointment: Appointment;
    visit: Visit;
    onBack: () => void;
    onEdit: (visit: Visit) => void;
    onDeleted: () => void;
    onPaymentDeleted: (visit: Visit) => void;
};

type Panel = 'treatment' | 'payment';

const METHOD_LABEL: Record<string, string> = {
    cash: 'Cash',
    visa: 'Card',
    instapay: 'Instapay',
    other: 'Other',
};

function methodLabel(payment: VisitPayment): string {
    if (payment.method === 'other') return payment.methodNote?.trim() || 'Other';
    return METHOD_LABEL[payment.method] ?? payment.method;
}

function monthOf(iso: string): string {
    const month = monthShort(dateKey(iso));
    return getLocale() === 'ar' ? month : month.toUpperCase();
}

export function VisitViewScreen({
    appointment,
    visit,
    onBack,
    onEdit,
    onDeleted,
    onPaymentDeleted,
}: VisitViewScreenProps) {
    const t = useT();
    useHideTabs();
    const [panel, setPanel] = useState<Panel>('treatment');
    const [menuOpen, setMenuOpen] = useState(false);
    const more = useRef<View>(null);
    const [menuTop, setMenuTop] = useState<number>(space[12]);

    function openMenu() {
        more.current?.measureInWindow((_x, y, _w, h) => {
            setMenuTop(y + h + space[1]);
            setMenuOpen(true);
        });
    }
    const [deletingVisit, setDeletingVisit] = useState(false);
    const [deletingPayment, setDeletingPayment] = useState<VisitPayment | null>(null);
    const { toast, showToast, hideToast } = useToast();

    const deleteVisit = useLocalMutation(api.deleteVisit);
    const deletePayment = useLocalMutation(api.deletePayment);

    function confirmDeleteVisit() {
        deleteVisit.mutate(visit.id, {
            onSuccess: () => {
                setDeletingVisit(false);
                onDeleted();
            },
            onError: (error) => {
                setDeletingVisit(false);
                showToast(describeError(error).body ?? describeError(error).title, 'problem');
            },
        });
    }

    function confirmDeletePayment() {
        if (!deletingPayment) return;
        deletePayment.mutate(deletingPayment.id, {
            onSuccess: (updated) => {
                setDeletingPayment(null);
                playCue('done');
                onPaymentDeleted(updated);
            },
            onError: (error) => {
                setDeletingPayment(null);
                showToast(describeError(error).title, 'problem');
            },
        });
    }

    const groups = toothGroupsOf(visit.procedures);
    const general = useGeneralClinic();
    const waived = checkupIsWaived(visit.procedures);
    const payments = visit.payments;
    const settled = (visit.balance ?? 0) <= 0;
    const priced = visit.chargedTotal !== null;
    const day = dateKey(appointment.startsAt);

    return (
        <View style={styles.screen} testID="visit-view-screen">
            <View style={styles.topbar}>
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Back"
                    onPress={onBack}
                    style={({ pressed }) => [styles.back, pressed && styles.backPressed]}
                >
                    <Chevron direction="back" size={10} tone="ink" />
                </Pressable>
                <Text variant="eyebrow" tone="muted" style={styles.grow}>
                    {t('VISIT')}
                </Text>
                <View ref={more} collapsable={false}>
                    <IconButton
                        accessibilityLabel={t('More')}
                        icon={<MoreIcon size={16} stroke={color.ink} />}
                        onPress={openMenu}
                        testID="visit-view-more"
                    />
                </View>
            </View>

            <View style={styles.identity}>
                <View style={styles.tile}>
                    <Text variant="title3" script="sans" weight="semibold" tone="inverse">
                        {dayOfMonth(day)}
                    </Text>
                    <Text variant="tag" tone="inverse" style={styles.tileMonth}>
                        {monthOf(appointment.startsAt)}
                    </Text>
                </View>

                <View style={styles.who}>
                    <Text variant="title2" weight="bold" numberOfLines={2}>
                        {appointment.patient.name}
                    </Text>
                    <Text variant="subhead" tone="muted">
                        {`${formatLongDate(day)} · ${formatTime12(appointment.startsAt)}`}
                    </Text>
                    <View style={styles.chipRow}>
                        <VisitStatusChip state={visit.completedAt ? 'finished' : 'unpaid'} />
                    </View>
                </View>
            </View>

            {payments ? (
                <View style={styles.tabs}>
                    <SegmentedControl<Panel>
                        accessibilityLabel="Treatment or payment"
                        value={panel}
                        onChange={setPanel}
                        segments={[
                            { value: 'treatment', label: 'Treatment' },
                            { value: 'payment', label: `${t('Payment')} · ${payments.length}` },
                        ]}
                    />
                </View>
            ) : null}

            <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.body}
                showsVerticalScrollIndicator={false}
            >
                {panel === 'treatment' || payments === null ? (
                    <>
                        <View style={styles.sectionHead}>
                            <Text variant="eyebrow" tone="muted">
                                {t('WHAT WAS DONE')}
                            </Text>
                            <Text variant="footnote" tone="muted">
                                {visit.procedures.length === 1
                                    ? t('1 procedure')
                                    : t('{count} procedures', { count: visit.procedures.length })}
                            </Text>
                        </View>

                        {groups.length === 0 ? (
                            <View style={styles.blank}>
                                <Text variant="subhead" tone="muted">
                                    {t('Nothing was recorded on this visit.')}
                                </Text>
                            </View>
                        ) : (
                            <View style={styles.groups}>
                                {groups.map((group) => (
                                    <View key={group.tooth ?? 'none'} style={styles.group}>
                                        <View style={styles.groupHead}>
                                            <View style={[styles.badge, !group.tooth && styles.badgeNone]}>
                                                <Text
                                                    variant="subhead"
                                                    weight="bold"
                                                    tone={group.tooth ? 'inverse' : 'muted'}
                                                >
                                                    {group.tooth ?? '—'}
                                                </Text>
                                            </View>

                                            <Text
                                                variant="subhead"
                                                weight="medium"
                                                tone="muted"
                                                numberOfLines={1}
                                                style={styles.grow}
                                            >
                                                {toothPosition(group.tooth, general)}
                                            </Text>

                                            {priced ? (
                                                <Text variant="callout" script="mono" weight="bold">
                                                    {formatAmount(
                                                        chargeableTotal(
                                                            group.items.map((line) => ({
                                                                ...line,
                                                                unitPrice: line.unitPrice ?? 0,
                                                            })),
                                                            waived,
                                                        ),
                                                    )}
                                                </Text>
                                            ) : null}
                                        </View>

                                        <View>
                                            {group.items.map((line) => (
                                                <View key={line.id} style={styles.line}>
                                                    <View style={styles.grow}>
                                                        <Text variant="callout" weight="semibold">
                                                            {line.quantity > 1
                                                                ? `${line.name} × ${line.quantity}`
                                                                : line.name}
                                                        </Text>
                                                        {waived && line.isCheckup ? (
                                                            <Text
                                                                variant="caption"
                                                                tone="muted"
                                                                style={styles.waivedNote}
                                                            >
                                                                {t('Not charged — other work was done')}
                                                            </Text>
                                                        ) : null}
                                                    </View>
                                                    {line.lineTotal !== null ? (
                                                        <>
                                                            <Text variant="eyebrow" tone="muted">
                                                                {t('EGP')}
                                                            </Text>
                                                            <Text variant="body" script="mono" weight="bold">
                                                                {formatAmount(line.lineTotal)}
                                                            </Text>
                                                        </>
                                                    ) : null}
                                                </View>
                                            ))}
                                        </View>
                                    </View>
                                ))}
                            </View>
                        )}

                        {appointment.note ? (
                            <View style={styles.note}>
                                <Text variant="eyebrow" tone="muted">
                                    {t('NOTE')}
                                </Text>
                                <Text variant="body" tone="ink2">
                                    {appointment.note}
                                </Text>
                            </View>
                        ) : null}

                        {visit.chargedTotal !== null ? (
                            <View style={styles.total}>
                                <Text variant="subhead" tone="muted">
                                    {t('Total cost')}
                                </Text>
                                <Text variant="headline" script="mono" weight="bold">
                                    {formatMoney(visit.chargedTotal)}
                                </Text>
                            </View>
                        ) : null}
                    </>
                ) : (
                    <>
                        <View style={styles.sectionHead}>
                            <Text variant="eyebrow" tone="muted">
                                {t('PAYMENTS RECEIVED')}
                            </Text>
                            <Text variant="footnote" tone="muted">
                                {t('{paid} of {charged}', {
                                    paid: formatMoney(visit.paidTotal ?? 0),
                                    charged: formatAmount(visit.chargedTotal ?? 0),
                                })}
                            </Text>
                        </View>

                        {payments.length === 0 ? (
                            <View style={styles.blank}>
                                <Text variant="subhead" tone="muted">
                                    {t('Nothing has been paid on this visit yet.')}
                                </Text>
                            </View>
                        ) : (
                            <View style={styles.payments}>
                                {payments.map((payment, index) => (
                                    <View
                                        key={payment.id}
                                        style={[styles.dateRow, index > 0 && styles.dateRowDivided]}
                                    >
                                        <View style={styles.stamp}>
                                            <Text variant="callout" script="mono" weight="bold">
                                                {dayOfMonth(dateKey(payment.paidAt))}
                                            </Text>
                                            <Text variant="tag" tone="muted">
                                                {monthOf(payment.paidAt)}
                                            </Text>
                                        </View>

                                        <Text
                                            variant="subhead"
                                            weight="semibold"
                                            tone="ink2"
                                            numberOfLines={1}
                                            style={styles.grow}
                                        >
                                            {t(methodLabel(payment))}
                                        </Text>

                                        <Text variant="eyebrow" tone="muted">
                                            {t('EGP')}
                                        </Text>
                                        <Text variant="body" script="mono" weight="bold">
                                            {formatAmount(payment.amount)}
                                        </Text>
                                        <IconButton
                                            accessibilityLabel={t('Remove this payment')}
                                            icon={<TrashIcon size={14} stroke={color.muted} />}
                                            variant="bare"
                                            tone="muted"
                                            onPress={() => setDeletingPayment(payment)}
                                            testID={`visit-view-payment-remove-${index}`}
                                        />
                                    </View>
                                ))}
                            </View>
                        )}

                        <View style={styles.total}>
                            <View style={styles.totalLabel}>
                                <View style={[styles.dot, settled ? styles.dotSettled : styles.dotDue]} />
                                <Text variant="subhead" tone="muted">
                                    {t(settled ? 'Paid in full' : 'Remaining balance')}
                                </Text>
                            </View>
                            <Text
                                variant="headline"
                                script="mono"
                                weight="bold"
                                tone={settled ? 'success' : 'due'}
                            >
                                {formatMoney(settled ? (visit.chargedTotal ?? 0) : (visit.balance ?? 0))}
                            </Text>
                        </View>
                    </>
                )}
            </ScrollView>

            {priced ? (
                <View style={styles.bar}>
                    <Button
                        label="Edit visit"
                        writes="edit"
                        block
                        onPress={() => onEdit(visit)}
                        testID="visit-view-edit"
                    />
                </View>
            ) : null}

            <PopoverMenu
                visible={menuOpen}
                onClose={() => setMenuOpen(false)}
                anchor={{ top: menuTop, end: space[4] }}
                items={[
                    {
                        key: 'delete',
                        label: t('Delete visit'),
                        icon: <TrashIcon size={16} stroke={color.danger} />,
                        danger: true,
                        onPress: () => {
                            setMenuOpen(false);
                            if (payments && payments.length > 0) {
                                showToast(
                                    t(
                                        'This visit has payments on it. Remove them first if they were entered by mistake.',
                                    ),
                                    'note',
                                );
                                return;
                            }
                            setDeletingVisit(true);
                        },
                    },
                ]}
            />

            <ConfirmSheet
                visible={deletingVisit}
                title="Delete this visit?"
                body={
                    appointment.channel === 'walk_in'
                        ? 'The visit and the walk-in it was made for are removed. This cannot be undone.'
                        : 'What was done is removed and the appointment goes back to booked. This cannot be undone.'
                }
                confirmLabel="Delete visit"
                onConfirm={confirmDeleteVisit}
                onCancel={() => setDeletingVisit(false)}
                destructive
                loading={deleteVisit.pending}
                writes="edit"
                testID="visit-view-delete-confirm"
            />

            <ConfirmSheet
                visible={deletingPayment !== null}
                title="Remove this payment?"
                body="Only for a payment that was never taken. One taken at the wrong figure is corrected from Edit visit, and both entries stay on the record."
                detail={
                    deletingPayment ? (
                        <Text variant="headline" script="mono" weight="bold" style={styles.confirmAmount}>
                            {formatMoney(deletingPayment.amount)}
                        </Text>
                    ) : null
                }
                confirmLabel="Remove payment"
                onConfirm={confirmDeletePayment}
                onCancel={() => setDeletingPayment(null)}
                destructive
                loading={deletePayment.pending}
                writes="edit"
                testID="visit-view-payment-delete-confirm"
            />

            <StatusToast toast={toast} onDismiss={hideToast} />
        </View>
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

    identity: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: space[3.5],
        paddingHorizontal: size.gutter,
        paddingTop: space[3.5],
        paddingBottom: space[4.5],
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
    who: { flex: 1, minWidth: 0, gap: space[1], alignItems: 'flex-start' },
    chipRow: { flexDirection: 'row', marginTop: space[1] },

    totalLabel: { flexDirection: 'row', alignItems: 'center', gap: space[2.5] },
    dot: { width: 7, height: 7, borderRadius: radius.full },
    dotSettled: { backgroundColor: color.success },
    dotDue: { backgroundColor: color.due },

    tabs: { paddingHorizontal: size.gutter, paddingTop: space[4], paddingBottom: space[1] },

    scroll: { flex: 1 },
    body: { paddingBottom: space[8] },

    sectionHead: {
        flexDirection: 'row',
        alignItems: 'baseline',
        justifyContent: 'space-between',
        paddingHorizontal: size.gutter,
        paddingTop: space[4],
        paddingBottom: space[2.5],
    },
    blank: { paddingHorizontal: size.gutter, paddingBottom: space[2] },
    grow: { flex: 1, minWidth: 0 },
    waivedNote: { marginTop: space[1] },
    note: {
        gap: space[1.5],
        marginHorizontal: size.gutter,
        padding: space[3.5],
        borderRadius: radius.lg,
        borderWidth: border.hair,
        borderColor: color.line,
        backgroundColor: color.surface,
    },

    groups: { gap: space[3], paddingHorizontal: size.gutter, paddingTop: space[0.5] },
    group: {
        borderRadius: radius.xl2,
        borderWidth: border.hair,
        borderColor: color.line,
        backgroundColor: color.surface,
        overflow: 'hidden',
    },
    groupHead: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[2.5],
        minHeight: 54,
        paddingStart: space[2.5],
        paddingEnd: space[3.5],
    },
    badge: {
        minWidth: 46,
        height: 37,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: space[1.5],
        borderRadius: radius.md,
        backgroundColor: color.ink,
    },
    badgeNone: {
        backgroundColor: color.surface2,
        borderWidth: border.hair,
        borderStyle: 'dashed',
        borderColor: color.line,
    },
    line: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[2.5],
        paddingHorizontal: space[3.5],
        paddingVertical: space[3],
        borderTopWidth: border.hair,
        borderTopColor: color.hair,
    },

    payments: { paddingHorizontal: size.gutter },
    confirmAmount: { marginTop: space[3] },
    dateRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        paddingVertical: space[3],
    },
    dateRowDivided: { borderTopWidth: border.hair, borderTopColor: color.hair },
    stamp: { width: 46, alignItems: 'center', justifyContent: 'center', gap: 1 },

    total: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginHorizontal: size.gutter,
        marginTop: space[3.5],
        paddingVertical: space[3.5],
        paddingHorizontal: space[4],
        borderRadius: radius.xl,
        backgroundColor: color.surface2,
    },

    notice: { paddingHorizontal: size.gutter, paddingBottom: space[2] },
    bar: {
        paddingHorizontal: size.gutter,
        paddingTop: space[3.5],
        paddingBottom: space[4],
        backgroundColor: color.canvas,
    },
});
