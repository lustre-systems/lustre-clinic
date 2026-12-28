import { Fragment } from 'react';
import { StyleSheet, View } from 'react-native';
import { phoneText } from '../../../components/domain';
import { usePanes } from '../../../components/ui';
import { useT } from '../../../i18n';
import { border, color, containsArabic, radius, space, Text } from '../../../theme';
import type { Patient } from '../data/types';
import { sentenceCase } from './format';
import { PatientContact } from './PatientContact';

export type PatientHeaderProps = {
    patient: Patient;
    branch?: string;
    onFailed: (message: string) => void;
};

export function PatientHeader({ patient, branch, onFailed }: PatientHeaderProps) {
    const t = useT();

    const { wide } = usePanes();
    const meta = (
        <View style={styles.meta}>
            <RefChip value={patient.ref} />

            {metaParts(patient, t).map((part, index) => (
                <Fragment key={part}>
                    {index > 0 ? <View style={styles.divider} /> : null}
                    <Text variant="subhead" script={containsArabic(part) ? undefined : 'mono'} tone="muted">
                        {part}
                    </Text>
                </Fragment>
            ))}

            {branch === undefined ? null : (
                <>
                    <View style={styles.divider} />
                    <Text variant="subhead" tone="muted" testID="patient-branch-label">
                        {branch}
                    </Text>
                </>
            )}
        </View>
    );
    const top = (
        <View style={styles.header}>
            <View style={styles.identity}>
                <Text variant={wide ? 'title2' : 'title'} weight="semibold" style={styles.name}>
                    {patient.name}
                </Text>
                {wide ? null : meta}
            </View>
            <PatientContact patient={patient} onFailed={onFailed} />
        </View>
    );

    // The card is narrower than a phone, so the details take a line of their own under the buttons.
    if (!wide) return top;
    return (
        <View style={styles.stacked}>
            {top}
            {meta}
        </View>
    );
}

function RefChip({ value }: { value: string }) {
    const t = useT();
    return (
        <View style={styles.ref} accessibilityLabel={t('Patient reference {ref}', { ref: value })}>
            <Text variant="tag" weight="bold" script="mono">
                {value}
            </Text>
        </View>
    );
}

function metaParts(patient: Patient, t: (copy: string) => string): string[] {
    const sex = sentenceCase(patient.gender);
    const who = [sex && t(sex), patient.age === null ? null : String(patient.age)].filter(Boolean).join(', ');

    return [who, patient.phone && phoneText(patient.phone)].filter((part): part is string => Boolean(part));
}

const styles = StyleSheet.create({
    header: { flexDirection: 'row', alignItems: 'flex-start', gap: space[3] },
    stacked: { gap: space[1] },
    identity: { flex: 1, gap: space[1.5] },
    name: { flexShrink: 1 },
    ref: {
        paddingHorizontal: space[2],
        paddingVertical: space[1],
        borderRadius: radius.sm,
        borderWidth: border.hair,
        borderColor: color.outline,
    },
    meta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space[2.5] },
    divider: { width: 1, height: 11, backgroundColor: color.outline },
});
