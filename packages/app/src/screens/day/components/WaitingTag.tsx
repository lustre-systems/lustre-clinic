import { StyleSheet, View } from 'react-native';
import { useT } from '../../../i18n';
import { color, radius, space } from '../../../theme';
import { openOf } from '../../requirements/copy';
import type { Appointment } from '../data';
import { LabIcon, RequirementIcon } from './icons';

type Waiting = Pick<Appointment, 'labStatus' | 'requirements'>;

/** What the visit still waits for, in words, for the row's own label. */
export function waitingLabels(appointment: Waiting, t: (copy: string) => string): string[] {
    const labels: string[] = [];
    if (openOf(appointment.requirements).length > 0) labels.push(t('Requirement not done'));
    if (appointment.labStatus === 'pending') labels.push(t('Lab not back yet'));
    return labels;
}

export function WaitingTag({ appointment }: { appointment: Waiting }) {
    const t = useT();
    const labels = waitingLabels(appointment, t);
    if (labels.length === 0) return null;
    const requirement = openOf(appointment.requirements).length > 0;
    return (
        <View
            accessible
            accessibilityRole="image"
            accessibilityLabel={labels.join(', ')}
            style={styles.tag}
            testID="waiting-tag"
        >
            {requirement ? <RequirementIcon size={13} stroke={color.due} width={2.2} /> : null}
            {appointment.labStatus === 'pending' ? (
                <LabIcon size={13} stroke={color.due} width={2.2} />
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    tag: {
        flexDirection: 'row',
        alignSelf: 'flex-start',
        gap: space[1.5],
        padding: space[1],
        borderRadius: radius.sm,
        backgroundColor: color.dueSoft,
    },
});
