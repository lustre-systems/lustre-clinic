import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Dot, type DotTone, Toast } from '../../../components/ui';
import { useT } from '../../../i18n';
import { color, radius, space, Text } from '../../../theme';
import { PatientContact } from '../../patients/components/PatientContact';

export type DetailHeadingProps = {
    patient: { name: string; phone: string };
    line: string;
    dot?: DotTone;
    onOpenRecord?: () => void;
};

/** The top of the card beside the day: who it is, and the two ways to reach them. */
export function DetailHeading({ patient, line, dot, onOpenRecord }: DetailHeadingProps) {
    const t = useT();
    const [problem, setProblem] = useState<string | null>(null);
    return (
        <View style={styles.heading}>
            <Pressable
                accessibilityRole={onOpenRecord ? 'button' : 'header'}
                accessibilityLabel={
                    onOpenRecord ? t("Open {name}'s record", { name: patient.name }) : patient.name
                }
                disabled={!onOpenRecord}
                onPress={onOpenRecord}
                style={({ pressed }) => [styles.who, pressed && styles.pressed]}
                testID="detail-heading"
            >
                <Text variant="title2" weight="semibold" numberOfLines={2}>
                    {patient.name}
                </Text>
                <View style={styles.line}>
                    {dot ? <Dot tone={dot} /> : null}
                    <Text variant="body" tone="muted" style={styles.lineText}>
                        {line}
                    </Text>
                </View>
            </Pressable>
            <PatientContact patient={patient} onFailed={setProblem} />
            <Toast
                visible={problem !== null}
                message={problem ?? ''}
                onDismiss={() => setProblem(null)}
                offset={0}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    heading: { flexDirection: 'row', alignItems: 'flex-start', gap: space[3] },
    who: { flex: 1, minWidth: 0, gap: space[0.5], borderRadius: radius.md },
    line: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
    lineText: { flexShrink: 1 },
    pressed: { backgroundColor: color.surface2 },
});
