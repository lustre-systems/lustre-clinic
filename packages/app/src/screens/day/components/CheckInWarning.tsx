import { StyleSheet, View } from 'react-native';
import { Button, Sheet } from '../../../components/ui';
import { useT } from '../../../i18n';
import { color, radius, space, Text } from '../../../theme';
import { RequirementRow } from '../../requirements/components/RequirementRow';
import { notDoneTitle, openOf } from '../../requirements/copy';
import { useRequirementWrites } from '../../requirements/useRequirementWrites';
import { procedureLabel } from '../agenda';
import { type Appointment, api } from '../data';
import { describeError } from '../errors';
import { formatTime12 } from '../time';

export type CheckInWarningProps = {
    visible: boolean;
    appointment: Appointment;
    onClose: () => void;
    onClosed: () => void;
    onChanged: () => void;
    onCheckIn: () => void;
};

/** Says what is not done yet when the patient arrives. Checking in is always still there. */
export function CheckInWarning({
    visible,
    appointment,
    onClose,
    onClosed,
    onChanged,
    onCheckIn,
}: CheckInWarningProps) {
    const t = useT();
    const writes = useRequirementWrites();
    const open = openOf(appointment.requirements);
    const clear = open.length === 0;
    const about = [appointment.patient.name, procedureLabel(appointment), formatTime12(appointment.startsAt)];

    return (
        <Sheet
            visible={visible}
            onClose={onClose}
            onClosed={onClosed}
            dismissable={!writes.pending}
            title={clear ? 'Everything is done' : notDoneTitle(open)}
            subtitle={about.filter(Boolean).join(' · ')}
            testID="check-in-warning"
            footer={
                <View style={styles.actions}>
                    <Button label="Not now" variant="ghost" onPress={onClose} style={styles.later} />
                    <Button
                        label={clear ? 'Check in' : 'Check in anyway'}
                        writes="checkIn"
                        disabled={writes.pending}
                        onPress={onCheckIn}
                        style={styles.anyway}
                        testID="check-in-anyway"
                    />
                </View>
            }
        >
            {clear ? null : (
                <View style={styles.card}>
                    {open.map((requirement) => (
                        <RequirementRow
                            key={requirement.id}
                            requirement={requirement}
                            writing={writes.pending}
                            onDone={() =>
                                writes.mutate(() => api.markRequirementsDone([requirement.id]), {
                                    onSuccess: onChanged,
                                })
                            }
                        />
                    ))}
                </View>
            )}
            {writes.error ? (
                <Text variant="subhead" tone="due">
                    {describeError(writes.error).title}
                </Text>
            ) : null}
            {clear ? null : (
                <Text variant="subhead" tone="muted">
                    {t('You can still check in. The doctor sees the same warning.')}
                </Text>
            )}
        </Sheet>
    );
}

const styles = StyleSheet.create({
    actions: { flexDirection: 'row', gap: space[2] },
    later: { flex: 1 },
    anyway: { flex: 1.6, paddingHorizontal: space[3] },
    card: {
        gap: space[2],
        paddingVertical: space[3],
        paddingHorizontal: space[3.5],
        borderRadius: radius.lg,
        backgroundColor: color.dueSoft,
    },
});
