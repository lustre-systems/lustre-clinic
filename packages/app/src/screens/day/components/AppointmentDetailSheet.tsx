import type { LabStatus } from '@lustre/shared';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { MoneyValue, StatusPill } from '../../../components/domain';
import {
    BesideTabs,
    Button,
    Callout,
    noteBlockedWrite,
    SidePanel,
    Switch,
    Tag,
    usePanes,
    writesPausedNow,
} from '../../../components/ui';
import { playCue } from '../../../feedback';
import { useT } from '../../../i18n';
import { useUnsaved } from '../../../shell/unsaved';
import { border, color, radius, size, space, Text } from '../../../theme';
import { PastVisits } from '../../patients/components/PatientGlimpse';
import { RequirementsCard } from '../../requirements/components/RequirementsCard';
import { RequirementsSheet } from '../../requirements/components/RequirementsSheet';
import { cancelNotice, noShowNotice } from '../../requirements/copy';
import { useRequirementWrites } from '../../requirements/useRequirementWrites';
import { bookingActions } from '../actions';
import {
    type Appointment,
    type AppointmentProcedure,
    api,
    useLocalMutation,
    useLocalQuery,
    type Visit,
    visitForAppointment,
} from '../data';
import { describeError } from '../errors';
import { dateKey, formatSpan, minutesOfDay, relativeDayLabel, todayKey } from '../time';
import { DetailHeading } from './DetailHeading';
import { CancelAppointmentIcon, CheckIcon, LabIcon, NoShowIcon, RescheduleIcon } from './icons';
import { PlanTiles } from './PlanTiles';

export type AppointmentDetailSheetProps = {
    visible: boolean;
    appointment: Appointment | null;
    onClose: () => void;
    onChanged: () => void;
    onCheckOut: (appointment: Appointment, visit: Visit) => void;
    onCheckIn: (appointment: Appointment) => void;
    onReschedule: (appointment: Appointment) => void;
    onOpenRecord: (appointment: Appointment) => void;
    onClosed?: () => void;
    inChair?: boolean;
};

type Confirming = 'cancel' | 'no-show' | null;

const TAIL: Partial<Record<Appointment['status'], string>> = {
    done: 'This visit is finished.',
    cancelled: 'This appointment was cancelled. The slot is free.',
    no_show: 'Marked as a no-show. The slot is free.',
};

export function AppointmentDetailSheet({
    visible,
    appointment,
    onClose,
    onChanged,
    onCheckOut,
    onCheckIn,
    onReschedule,
    onOpenRecord,
    onClosed,
    inChair = false,
}: AppointmentDetailSheetProps) {
    const t = useT();
    const { wide, bar, roomy } = usePanes();
    const [confirming, setConfirming] = useState<Confirming>(null);

    const awaitPayment = useLocalMutation(api.awaitPayment);
    const cancel = useLocalMutation(api.cancel);
    const noShow = useLocalMutation(api.markNoShow);
    const setNeedsLab = useLocalMutation((input: { id: string; needsLab: boolean }) =>
        api.setNeedsLab(input.id, input.needsLab),
    );
    const labReady = useLocalMutation(api.markLabReady);
    const [labWrite, setLabWrite] = useState<{ status: LabStatus | null; at: number } | null>(null);

    const status = appointment?.status;
    const hasVisit = status === 'checked_in' || status === 'awaiting_payment' || status === 'done';

    const visit = useLocalQuery<Visit | null>(
        `visit:${appointment?.id ?? 'none'}`,
        () => (appointment ? visitForAppointment(appointment.id) : Promise.resolve(null)),
        { enabled: visible && hasVisit },
    );

    const labWriting = setNeedsLab.pending || labReady.pending;
    const requirementWrites = useRequirementWrites();
    const [listing, setListing] = useState(false);
    const writing =
        awaitPayment.pending || cancel.pending || noShow.pending || labWriting || requirementWrites.pending;
    useUnsaved(false, { busy: writing });
    const writeError = awaitPayment.error ?? cancel.error ?? noShow.error;
    const labError = setNeedsLab.error ?? labReady.error;

    function after() {
        playCue('done');
        setConfirming(null);
        onChanged();
        onClose();
    }

    function close() {
        setConfirming(null);
        setListing(false);
        onClose();
    }

    if (!appointment) {
        return <SidePanel visible={visible} onClose={close} onClosed={onClosed} title="Appointment" />;
    }

    const startMinutes = minutesOfDay(appointment.startsAt);
    const span = formatSpan(startMinutes, startMinutes + appointment.durationMinutes);
    const labStatus =
        labWrite && Date.parse(appointment.updatedAt) < labWrite.at ? labWrite.status : appointment.labStatus;

    function labWritten(result: { labStatus: LabStatus | null; updatedAt: string }) {
        setLabWrite({ status: result.labStatus, at: Date.parse(result.updatedAt) });
        onChanged();
    }

    const openRecord = writing
        ? undefined
        : () => {
              close();
              onOpenRecord(appointment);
          };

    // With requirements the card is longer, and its buttons come down level with the side tabs.
    const hasRequirements = (appointment.requirements ?? []).length > 0;
    const controls = (
        <>
            <LabPanel
                status={labStatus}
                editable={appointment.status === 'booked'}
                markingReady={labReady.pending}
                disabled={writing}
                onSwitch={(needsLab) => {
                    if (writesPausedNow()) {
                        noteBlockedWrite('edit');
                        return;
                    }
                    labReady.reset();
                    setNeedsLab.mutate({ id: appointment.id, needsLab }, { onSuccess: labWritten });
                }}
                onReady={() => {
                    setNeedsLab.reset();
                    labReady.mutate(appointment.id, {
                        onSuccess: (result) => {
                            playCue('done');
                            labWritten(result);
                        },
                    });
                }}
            />

            {labError ? (
                <Callout tone="warning" title={describeError(labError).title}>
                    {describeError(labError).body ?? ''}
                </Callout>
            ) : null}

            {hasVisit ? (
                <VisitPanel
                    visit={visit.data ?? null}
                    loading={visit.status === 'loading'}
                    failed={visit.status === 'error'}
                    onRetry={visit.refetch}
                />
            ) : null}

            {writeError ? (
                <Callout tone="warning" title={describeError(writeError, 'check-in').title}>
                    {describeError(writeError, 'check-in').body ?? ''}
                </Callout>
            ) : null}

            <SecondaryActions
                appointment={appointment}
                confirming={confirming}
                setConfirming={setConfirming}
                sendingToDesk={awaitPayment.pending}
                cancelling={cancel.pending}
                markingNoShow={noShow.pending}
                onSendToDesk={() => awaitPayment.mutate(appointment.id, { onSuccess: after })}
                onCancel={() => cancel.mutate(appointment.id, { onSuccess: after })}
                onNoShow={() => noShow.mutate(appointment.id, { onSuccess: after })}
                onReschedule={() => {
                    close();
                    onReschedule(appointment);
                }}
            />
        </>
    );

    const main = (
        <>
            <View style={styles.headline}>
                <StatusPill status={appointment.status} inChair={inChair} withDot />
                {appointment.channel === 'walk_in' ? <Tag tone="muted">WALK-IN</Tag> : null}
                <Text variant="footnote" script="mono" weight="medium" tone="muted">
                    {t('Patient #{ref}', { ref: appointment.patient.ref })}
                </Text>
            </View>

            <View style={styles.facts}>
                {wide ? (
                    <PlanTiles procedures={appointment.procedures} minutes={appointment.durationMinutes} />
                ) : (
                    <Text variant="headline" weight="semibold">
                        {planLine(appointment.procedures) ??
                            t('Nothing planned — it will be decided in the chair.')}
                    </Text>
                )}
                {appointment.note ? (
                    <Text variant="subhead" tone="ink2">
                        {appointment.note}
                    </Text>
                ) : null}
            </View>

            <RequirementsCard
                requirements={appointment.requirements}
                writes={requirementWrites}
                busy={writing}
                onChanged={onChanged}
                onOpen={() => setListing(true)}
            />

            {hasRequirements ? <BesideTabs>{controls}</BesideTabs> : controls}
        </>
    );
    const past =
        wide && !confirming ? (
            <BesideTabs>
                <PastVisits
                    patientId={appointment.patient.id}
                    except={appointment.id}
                    count={bar === 'side' ? 6 : 12}
                    money
                />
            </BesideTabs>
        ) : null;

    return (
        <>
            <SidePanel
                visible={visible}
                onClose={close}
                onClosed={onClosed}
                dismissable={!writing}
                title={appointment.patient.name}
                subtitle={`${span} · ${t('{minutes} min', { minutes: appointment.durationMinutes })}`}
                onTitlePress={openRecord}
                heading={
                    <DetailHeading
                        key={appointment.patient.id}
                        patient={appointment.patient}
                        line={`${relativeDayLabel(dateKey(appointment.startsAt))} · ${span}`}
                        onOpenRecord={openRecord}
                    />
                }
                titleAccessibilityLabel={t("Open {name}'s record", { name: appointment.patient.name })}
                testID="appointment-detail"
                footer={
                    confirming ? null : (
                        <PrimaryAction
                            appointment={appointment}
                            visit={visit.data ?? null}
                            visitLoading={visit.status === 'loading'}
                            checkingIn={false}
                            onCheckIn={() => {
                                close();
                                onCheckIn(appointment);
                            }}
                            onCheckOut={(loaded) => onCheckOut(appointment, loaded)}
                        />
                    )
                }
            >
                {roomy ? (
                    <View style={styles.columns}>
                        <View style={styles.column}>{main}</View>
                        <View style={[styles.column, styles.second]}>{past}</View>
                    </View>
                ) : (
                    <>
                        {main}
                        {past}
                    </>
                )}
            </SidePanel>
            <RequirementsSheet
                visible={visible && listing}
                patient={appointment.patient}
                onClose={() => setListing(false)}
                onChanged={onChanged}
            />
        </>
    );
}

function PrimaryAction({
    appointment,
    visit,
    visitLoading,
    checkingIn,
    onCheckIn,
    onCheckOut,
}: {
    appointment: Appointment;
    visit: Visit | null;
    visitLoading: boolean;
    checkingIn: boolean;
    onCheckIn: () => void;
    onCheckOut: (visit: Visit) => void;
}) {
    switch (appointment.status) {
        case 'booked':
            return bookingActions(appointment, todayKey()).checkIn ? (
                <Button
                    label="Check in"
                    writes="checkIn"
                    block
                    icon={<CheckIcon size={18} stroke={color.inverse} width={2.4} />}
                    loading={checkingIn}
                    onPress={onCheckIn}
                />
            ) : null;

        case 'checked_in':
        case 'awaiting_payment':
            return (
                <Button
                    label="Check out"
                    writes="checkIn"
                    block
                    loading={visitLoading}
                    disabled={!visit && !visitLoading}
                    onPress={() => visit && onCheckOut(visit)}
                />
            );

        default:
            return null;
    }
}

function SecondaryActions({
    appointment,
    confirming,
    setConfirming,
    sendingToDesk,
    cancelling,
    markingNoShow,
    onSendToDesk,
    onCancel,
    onNoShow,
    onReschedule,
}: {
    appointment: Appointment;
    confirming: Confirming;
    setConfirming: (next: Confirming) => void;
    sendingToDesk: boolean;
    cancelling: boolean;
    markingNoShow: boolean;
    onSendToDesk: () => void;
    onCancel: () => void;
    onNoShow: () => void;
    onReschedule: () => void;
}) {
    const t = useT();
    const status = appointment.status;

    if (status === 'checked_in') {
        return (
            <Group>
                <Button
                    label="Send to the desk"
                    writes="edit"
                    variant="secondary"
                    size="md"
                    block
                    loading={sendingToDesk}
                    onPress={onSendToDesk}
                />
            </Group>
        );
    }

    if (status !== 'booked') {
        const tail = TAIL[status];
        return tail ? (
            <Group>
                <Text variant="subhead" tone="muted">
                    {t(tail)}
                </Text>
            </Group>
        ) : null;
    }

    if (confirming) {
        const isCancel = confirming === 'cancel';
        return (
            <Group>
                <Text variant="headline" weight="semibold">
                    {isCancel ? t('Cancel this appointment?') : t('Mark this a no-show?')}
                </Text>
                <Text variant="subhead" tone="muted" style={styles.confirmBody}>
                    {isCancel
                        ? cancelNotice(appointment.requirements, t)
                        : noShowNotice(appointment.requirements, t)}
                </Text>
                <View style={styles.confirmRow}>
                    <Button
                        label="Keep it"
                        variant="ghost"
                        size="md"
                        onPress={() => setConfirming(null)}
                        style={styles.confirmHalf}
                    />
                    <Button
                        label={isCancel ? 'Cancel it' : 'No-show'}
                        writes="booking"
                        variant="danger"
                        size="md"
                        loading={isCancel ? cancelling : markingNoShow}
                        onPress={isCancel ? onCancel : onNoShow}
                        style={styles.confirmHalf}
                    />
                </View>
            </Group>
        );
    }

    const actions = bookingActions(appointment, todayKey());
    return (
        <View style={styles.tiles}>
            <Tile
                label="Reschedule"
                icon={<RescheduleIcon size={20} stroke={color.ink} />}
                onPress={onReschedule}
                testID="appointment-reschedule"
            />
            {actions.noShow ? (
                <Tile
                    label="No-show"
                    icon={<NoShowIcon size={20} stroke={color.ink2} />}
                    onPress={() => setConfirming('no-show')}
                    testID="appointment-no-show"
                />
            ) : null}
            <Tile
                label="Cancel"
                accessibilityLabel="Cancel appointment"
                danger
                icon={<CancelAppointmentIcon size={20} stroke={color.dangerText} />}
                onPress={() => setConfirming('cancel')}
                testID="appointment-cancel"
            />
        </View>
    );
}

function Tile({
    label,
    accessibilityLabel,
    icon,
    danger = false,
    onPress,
    testID,
}: {
    label: string;
    accessibilityLabel?: string;
    icon: ReactNode;
    danger?: boolean;
    onPress: () => void;
    testID: string;
}) {
    const t = useT();
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(accessibilityLabel ?? label)}
            onPress={onPress}
            testID={testID}
            style={({ pressed }) => [styles.tile, danger && styles.tileDanger, pressed && styles.tilePressed]}
        >
            {icon}
            <Text variant="subhead" weight="semibold" tone={danger ? 'danger' : 'ink'}>
                {t(label)}
            </Text>
        </Pressable>
    );
}

function Group({ children }: { children: ReactNode }) {
    return (
        <View style={styles.group}>
            <View style={styles.rule} />
            <View style={styles.actions}>{children}</View>
        </View>
    );
}

function VisitPanel({
    visit,
    loading,
    failed,
    onRetry,
}: {
    visit: Visit | null;
    loading: boolean;
    failed: boolean;
    onRetry: () => void;
}) {
    const t = useT();
    if (loading) {
        return (
            <View style={styles.panel}>
                <Text variant="subhead" tone="muted">
                    {t('Loading the visit…')}
                </Text>
            </View>
        );
    }

    if (failed) {
        return (
            <View style={styles.panel}>
                <Text variant="subhead" tone="due">
                    {t('The visit could not be loaded.')}
                </Text>
                <Button label="Try again" variant="text" size="md" onPress={onRetry} />
            </View>
        );
    }

    if (!visit) {
        return (
            <View style={styles.panel}>
                <Text variant="subhead" tone="muted">
                    {t(
                        'This patient was checked in before the app was opened, so the visit is not to hand. Open it from the visit screen to check them out.',
                    )}
                </Text>
            </View>
        );
    }

    return (
        <View style={styles.panel}>
            {visit.chargedTotal !== null ? (
                <View style={styles.money}>
                    <Text variant="subhead" tone="muted">
                        {t('Charged')}
                    </Text>
                    <MoneyValue piastres={visit.chargedTotal} />
                </View>
            ) : null}
            {visit.paidTotal !== null ? (
                <View style={styles.money}>
                    <Text variant="subhead" tone="muted">
                        {t('Paid')}
                    </Text>
                    <MoneyValue piastres={visit.paidTotal} tone="success" />
                </View>
            ) : null}
            {visit.balance !== null && visit.balance > 0 ? (
                <View style={styles.money}>
                    <Text variant="subhead" tone="muted">
                        {t('Outstanding')}
                    </Text>
                    <MoneyValue piastres={visit.balance} tone="due" />
                </View>
            ) : null}
        </View>
    );
}

function LabPanel({
    status,
    editable,
    markingReady,
    disabled,
    onSwitch,
    onReady,
}: {
    status: LabStatus | null;
    editable: boolean;
    markingReady: boolean;
    disabled: boolean;
    onSwitch: (needsLab: boolean) => void;
    onReady: () => void;
}) {
    const t = useT();
    if (!editable && status === null) return null;

    const tint = status === 'pending' ? styles.labPending : status === 'ready' ? styles.labReady : null;

    return (
        <View style={[styles.lab, tint]} testID="appointment-lab">
            <View style={styles.labRow}>
                <LabIcon
                    size={18}
                    stroke={
                        status === 'pending' ? color.due : status === 'ready' ? color.success : color.muted
                    }
                />
                <View style={styles.labText}>
                    <Text variant="callout" weight="semibold">
                        {t('Needs lab')}
                    </Text>
                    <Text
                        variant="footnote"
                        weight={status ? 'semibold' : 'regular'}
                        tone={status === 'pending' ? 'dueText' : status === 'ready' ? 'successText' : 'muted'}
                    >
                        {status === 'pending'
                            ? t('Not back from the lab yet')
                            : status === 'ready'
                              ? t('Back from the lab')
                              : t('A crown, bridge or denture')}
                    </Text>
                </View>
                {editable ? (
                    <Switch
                        value={status !== null}
                        onValueChange={onSwitch}
                        disabled={disabled}
                        accessibilityLabel="Needs lab"
                        testID="appointment-needs-lab"
                    />
                ) : null}
            </View>
            {editable && status === 'pending' ? (
                <Button
                    label="Mark lab arrived"
                    writes="edit"
                    variant="inverse"
                    size="md"
                    block
                    icon={<CheckIcon size={17} stroke={color.ink} width={2.4} />}
                    loading={markingReady}
                    disabled={disabled && !markingReady}
                    onPress={onReady}
                    testID="appointment-lab-arrived"
                />
            ) : null}
        </View>
    );
}

function planLine(procedures: readonly AppointmentProcedure[]): string | null {
    if (procedures.length === 0) return null;
    return procedures
        .map((procedure) => {
            const name =
                procedure.quantity > 1 ? `${procedure.name} × ${procedure.quantity}` : procedure.name;
            return procedure.tooth ? `${name} · ${procedure.tooth}` : name;
        })
        .join(', ');
}

const styles = StyleSheet.create({
    headline: { flexDirection: 'row', alignItems: 'center', gap: space[2], flexWrap: 'wrap' },
    facts: { gap: space[1.5] },
    columns: { flexDirection: 'row', gap: space[7] },
    column: { flex: 1, minWidth: 0, gap: space[4] },
    second: { paddingStart: space[7], borderStartWidth: border.hair, borderStartColor: color.line },
    lab: {
        paddingVertical: space[3],
        paddingHorizontal: space[3.5],
        gap: space[2.5],
        backgroundColor: color.canvas,
        borderRadius: radius.lg,
    },
    labPending: { backgroundColor: color.dueSoft },
    labReady: { backgroundColor: color.successSoft },
    labRow: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
    labText: { flex: 1, gap: space[0.5] },
    tiles: { flexDirection: 'row', gap: space[2], marginTop: space[1] },
    tile: {
        flex: 1,
        minHeight: 76,
        alignItems: 'center',
        justifyContent: 'center',
        gap: space[1.5],
        borderRadius: radius.xl,
        backgroundColor: color.surface2,
    },
    tileDanger: { backgroundColor: color.dangerSoft },
    tilePressed: { opacity: 0.72 },
    panel: {
        padding: space[3.5],
        gap: space[2],
        backgroundColor: color.canvas,
        borderRadius: radius.xl,
    },
    money: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    group: { marginTop: space[2], gap: space[4] },
    rule: { marginHorizontal: -size.gutter, height: 1, backgroundColor: color.hair },
    actions: { gap: space[2] },
    confirmBody: { marginBottom: space[1] },
    confirmRow: { flexDirection: 'row', gap: space[2] },
    confirmHalf: { flex: 1 },
});
