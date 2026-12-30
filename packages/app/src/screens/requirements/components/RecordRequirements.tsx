import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Chevron } from '../../../components/ui';
import { useT } from '../../../i18n';
import { border, color, radius, space, Text } from '../../../theme';
import { RequirementIcon } from '../../day/components/icons';
import { api, useLocalQuery } from '../../day/data';
import { listOf, openCount, openOf } from '../copy';
import { RequirementsSheet } from './RequirementsSheet';

/** What a patient still has to do, at the top of their record, and the way in to all of it. */
export function RecordRequirements({ patient }: { patient: { id: string; name: string } }) {
    const t = useT();
    const [open, setOpen] = useState(false);
    const list = useLocalQuery(`requirements:${patient.id}`, () => api.requirementsOf(patient.id));
    if (!list.data) return null;

    const waiting = openOf(list.data).filter((row) => row.current);
    const some = waiting.length > 0;
    const title = some ? openCount(waiting.length) : t('Requirements');
    const names = waiting.map((row) => row.name);
    const line = some ? listOf(names) : t('Nothing is needed before the next visit');

    return (
        <>
            <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${title}, ${line}`}
                onPress={() => setOpen(true)}
                style={({ pressed }) => [
                    styles.card,
                    some ? styles.some : styles.none,
                    pressed && styles.pressed,
                ]}
                testID="record-requirements"
            >
                <RequirementIcon size={18} stroke={some ? color.due : color.muted} />
                <View style={styles.text}>
                    <Text variant="callout" weight="semibold">
                        {title}
                    </Text>
                    <Text
                        variant="footnote"
                        weight={some ? 'semibold' : 'regular'}
                        tone={some ? 'dueText' : 'muted'}
                        numberOfLines={1}
                    >
                        {line}
                    </Text>
                </View>
                <Chevron />
            </Pressable>
            <RequirementsSheet
                visible={open}
                patient={patient}
                onClose={() => setOpen(false)}
                onChanged={list.refetch}
            />
        </>
    );
}

const styles = StyleSheet.create({
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        minHeight: 58,
        marginTop: space[3],
        paddingVertical: space[2],
        paddingHorizontal: space[3.5],
        borderRadius: radius.lg,
        borderWidth: border.hair,
    },
    some: { borderColor: color.dueSoft, backgroundColor: color.dueSoft },
    none: { borderColor: color.line, backgroundColor: color.surface },
    text: { flex: 1, minWidth: 0, gap: space[0.5] },
    pressed: { opacity: 0.6 },
});
