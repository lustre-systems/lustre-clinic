import type { CopyVars } from '@lustre/shared';
import { type ReactNode, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { StatusPill } from '../../../components/domain';
import { BesideTabs, Button, SidePanel, usePanes } from '../../../components/ui';
import { useT } from '../../../i18n';
import { useUnsaved } from '../../../shell/unsaved';
import { border, color, radius, space, Text } from '../../../theme';
import { AboutPatient, PastVisits } from '../../patients/components/PatientGlimpse';
import { RequirementsCard } from '../../requirements/components/RequirementsCard';
import { RequirementsSheet } from '../../requirements/components/RequirementsSheet';
import { useRequirementWrites } from '../../requirements/useRequirementWrites';
import type { Appointment } from '../data';
import { dateKey, formatSpan, minutesOfDay, relativeDayLabel } from '../time';
import { DetailHeading } from './DetailHeading';
import { PlanSummary } from './PlanSummary';
import { PlanTiles } from './PlanTiles';

export type DoctorVisitSheetProps = {
    visible: boolean;
    appointment: Appointment | null;
    onClose: () => void;
    onChanged: () => void;
    onOpenRecord: (appointment: Appointment) => void;
    onRecord: (appointment: Appointment) => void;
    onEditBooking: (appointment: Appointment) => void;
    recording?: boolean;
    onClosed?: () => void;
    inChair?: boolean;
    /** Whole minutes since they checked in or sat down, whichever they are doing now. */
    minutesIn?: number | null;
};

export function DoctorVisitSheet({
    visible,
    appointment,
    onClose,
    onChanged,
    onOpenRecord,
    onRecord,
    onEditBooking,
    recording = false,
    onClosed,
    inChair = false,
    minutesIn = null,
}: DoctorVisitSheetProps) {
    const t = useT();
    const { wide, bar } = usePanes();
    const arrived =
        appointment?.status === 'checked_in' ||
        appointment?.status === 'awaiting_payment' ||
        appointment?.status === 'done';
    const booked = appointment?.status === 'booked';
    const writes = useRequirementWrites();
    useUnsaved(false, { busy: writes.pending });
    const [listing, setListing] = useState(false);

    const needed = appointment?.requirements ?? [];
    const requirements =
        appointment && needed.length > 0 ? (
            <RequirementsCard
                requirements={needed}
                writes={writes}
                onChanged={onChanged}
                onOpen={() => setListing(true)}
            />
        ) : null;

    return (
        <>
            <SidePanel
                visible={visible}
                onClose={onClose}
                onClosed={onClosed}
                testID="doctor-visit-sheet"
                hug={bar === 'side' && !requirements}
                heading={
                    appointment ? (
                        <DetailHeading
                            key={appointment.patient.id}
                            patient={appointment.patient}
                            line={standingLine(appointment, inChair, minutesIn, t)}
                            dot={
                                inChair ? 'success' : appointment.status === 'checked_in' ? 'due' : undefined
                            }
                        />
                    ) : undefined
                }
                footer={
                    appointment ? (
                        <View style={wide ? styles.pair : styles.footer}>
                            {arrived ? (
                                <Button
                                    label={
                                        appointment.status === 'done'
                                            ? wide
                                                ? 'Edit visit'
                                                : 'Edit what was done'
                                            : wide
                                              ? 'Record visit'
                                              : 'Record what was done'
                                    }
                                    block
                                    style={wide ? styles.half : undefined}
                                    loading={recording}
                                    onPress={() => onRecord(appointment)}
                                    writes="edit"
                                    testID="doctor-record"
                                />
                            ) : null}
                            {booked ? (
                                <Button
                                    label="Edit booking"
                                    block
                                    style={wide ? styles.half : undefined}
                                    onPress={() => onEditBooking(appointment)}
                                    writes="booking"
                                    testID="doctor-edit-booking"
                                />
                            ) : null}
                            <Button
                                label={wide ? 'Open record' : 'Open patient record'}
                                variant={arrived || booked ? (wide ? 'secondary' : 'ghost') : undefined}
                                block
                                style={wide ? styles.half : undefined}
                                onPress={() => onOpenRecord(appointment)}
                                testID="open-record"
                            />
                        </View>
                    ) : null
                }
            >
                {appointment && wide ? (
                    <DoctorCard appointment={appointment} requirements={requirements} />
                ) : null}
                {appointment && !wide ? (
                    <>
                        <Identity appointment={appointment} inChair={inChair} />

                        <PlanSummary procedures={appointment.procedures} label="IN FOR" />

                        {requirements}

                        {appointment.note ? (
                            <View style={styles.note}>
                                <Text variant="eyebrow" tone="muted">
                                    {t('NOTE FROM THE DESK')}
                                </Text>
                                <Text variant="body" tone="ink2" style={styles.noteText}>
                                    {appointment.note}
                                </Text>
                            </View>
                        ) : null}
                    </>
                ) : null}
            </SidePanel>
            {appointment ? (
                <RequirementsSheet
                    visible={visible && listing}
                    patient={appointment.patient}
                    onClose={() => setListing(false)}
                    onChanged={onChanged}
                />
            ) : null}
        </>
    );
}

function standingLine(
    appointment: Appointment,
    inChair: boolean,
    minutes: number | null,
    t: (copy: string, vars?: CopyVars) => string,
): string {
    if (minutes !== null && inChair) return t('In the chair, {minutes} min', { minutes });
    if (minutes !== null && appointment.status === 'checked_in')
        return t('Waiting, {minutes} min', { minutes });
    return slotLabel(appointment);
}

/** On a foldable the card stays short; a tablet has the height for the clinic's questions and more visits. */
function DoctorCard({ appointment, requirements }: { appointment: Appointment; requirements: ReactNode }) {
    const t = useT();
    const { bar, roomy } = usePanes();
    const tall = bar === 'bottom';
    const past = (
        <PastVisits patientId={appointment.patient.id} except={appointment.id} count={tall ? 7 : 2} />
    );
    return (
        <View style={roomy ? styles.columns : styles.column}>
            <View style={[styles.column, roomy && styles.side]}>
                <PlanTiles procedures={appointment.procedures} minutes={appointment.durationMinutes} />
                {requirements}
                {appointment.note ? (
                    <View>
                        <Text variant="subhead" weight="semibold" tone="muted">
                            {t('Note from the desk')}
                        </Text>
                        <Text variant="body" tone="ink2">
                            {appointment.note}
                        </Text>
                    </View>
                ) : null}
                {tall ? <AboutPatient patientId={appointment.patient.id} /> : null}
                {roomy ? null : requirements ? <BesideTabs>{past}</BesideTabs> : past}
            </View>
            {roomy ? <View style={[styles.side, styles.second]}>{past}</View> : null}
        </View>
    );
}

function Identity({ appointment, inChair }: { appointment: Appointment; inChair: boolean }) {
    const t = useT();
    return (
        <View style={styles.identity}>
            <View style={styles.tile}>
                <Text variant="title3" script="sans" weight="semibold" tone="inverse">
                    {String(appointment.durationMinutes)}
                </Text>
                <Text variant="tag" tone="inverse" style={styles.tileSub}>
                    {t('MIN')}
                </Text>
            </View>

            <View style={styles.who}>
                <Text variant="title2" weight="semibold" numberOfLines={2}>
                    {appointment.patient.name}
                </Text>
                <Text variant="subhead" tone="muted">
                    {slotLabel(appointment)}
                </Text>
                <View style={styles.status}>
                    <StatusPill status={appointment.status} inChair={inChair} withDot />
                </View>
            </View>
        </View>
    );
}

function slotLabel(appointment: Appointment): string {
    const start = new Date(appointment.startsAt);
    const from = minutesOfDay(appointment.startsAt);
    return `${relativeDayLabel(dateKey(start))} · ${formatSpan(from, from + appointment.durationMinutes)}`;
}

const styles = StyleSheet.create({
    footer: { gap: space[2] },
    pair: { flexDirection: 'row', gap: space[2] },
    half: { flex: 1, minWidth: 0 },
    columns: { flexDirection: 'row', gap: space[7] },
    // A width, not a flex: turning a stack into a row, Yoga keeps the height it had measured as the flex basis.
    side: { width: '50%', flexShrink: 1, minWidth: 0 },
    column: { gap: space[4] },
    second: { paddingStart: space[7], borderStartWidth: border.hair, borderStartColor: color.line },
    identity: { flexDirection: 'row', alignItems: 'flex-start', gap: space[3.5] },
    tile: {
        width: 64,
        height: 56,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 1,
        borderRadius: radius.xl2,
        backgroundColor: color.ink,
    },
    tileSub: { opacity: 0.62 },
    who: { flex: 1, gap: space[1] },
    status: { flexDirection: 'row', paddingTop: space[1] },

    note: {
        gap: space[1.5],
    },
    noteText: {
        lineHeight: 21,
        padding: space[3],
        borderRadius: radius.lg,
        borderWidth: border.hair,
        borderColor: color.line,
        backgroundColor: color.canvas,
    },
});
