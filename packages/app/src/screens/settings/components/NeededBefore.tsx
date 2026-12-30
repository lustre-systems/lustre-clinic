import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
    AddButton,
    Button,
    Card,
    CardDivider,
    IconButton,
    SectionLabel,
    Sheet,
} from '../../../components/ui';
import { useT } from '../../../i18n';
import { color, size, space, Text } from '../../../theme';
import { RequirementIcon } from '../../day/components/icons';
import { api, useLocalQuery } from '../../day/data';
import { type PickedName, togglePicked } from '../../requirements/choices';
import { RequirementPicker } from '../../requirements/components/RequirementPicker';
import { CloseIcon } from './icons';

export type NeededBeforeProps = {
    procedure: string;
    picked: readonly PickedName[];
    onChange: (picked: PickedName[]) => void;
    disabled?: boolean;
};

/** What a patient needs before this procedure. Saved with the rest of the procedure. */
export function NeededBefore({ procedure, picked, onChange, disabled = false }: NeededBeforeProps) {
    const t = useT();
    const [choosing, setChoosing] = useState(false);
    const names = useLocalQuery('requirement-names', api.requirementNames, { enabled: choosing });
    const name = procedure.trim();

    return (
        <View style={styles.section}>
            <SectionLabel inset={false}>NEEDED BEFORE IT</SectionLabel>
            <Card testID="needed-before">
                {picked.map((row, index) => (
                    <View key={row.name}>
                        {index > 0 ? <CardDivider /> : null}
                        <View style={styles.row}>
                            <RequirementIcon size={16} stroke={color.ink2} />
                            <Text variant="body" weight="medium" style={styles.name}>
                                {row.name}
                            </Text>
                            <IconButton
                                accessibilityLabel={t('Remove {name}', { name: row.name })}
                                variant="bare"
                                size={size.row}
                                icon={<CloseIcon size={16} />}
                                disabled={disabled}
                                onPress={() => onChange(togglePicked(picked, row))}
                                testID={`needed-remove-${index}`}
                            />
                        </View>
                    </View>
                ))}
                <AddButton
                    variant="footer"
                    label="Add a requirement"
                    disabled={disabled}
                    onPress={() => setChoosing(true)}
                    testID="needed-add"
                />
            </Card>
            <Text variant="footnote" tone="muted">
                {t(
                    'Added to the patient when this is planned or booked. Changing the list does not touch patients who already have it.',
                )}
            </Text>

            <Sheet
                visible={choosing}
                onClose={() => setChoosing(false)}
                title={name ? t('Needed before {procedure}', { procedure: name }) : t('Needed before it')}
                subtitle={t('{count} chosen', { count: picked.length })}
                testID="needed-sheet"
                footer={<Button label="Done" block onPress={() => setChoosing(false)} testID="needed-done" />}
            >
                <RequirementPicker names={names} picked={picked} onChange={onChange} />
            </Sheet>
        </View>
    );
}

const styles = StyleSheet.create({
    section: { gap: space[2] },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        minHeight: size.control,
        paddingStart: space[4],
        paddingEnd: space[1],
    },
    name: { flex: 1 },
});
