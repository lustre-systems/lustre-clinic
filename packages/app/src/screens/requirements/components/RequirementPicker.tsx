import { MAX_REQUIREMENT_NAME } from '@lustre/shared';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button, Card, CardDivider, SearchField } from '../../../components/ui';
import { useT } from '../../../i18n';
import { color, size, space, Text } from '../../../theme';
import { PlusIcon, SearchIcon } from '../../day/components/icons';
import type { QueryResult, RequirementName } from '../../day/data';
import { describeError } from '../../day/errors';
import { isPicked, type PickedName, pickedFrom, pickerRows, togglePicked } from '../choices';
import { CheckBox } from './CheckBox';

export type RequirementPickerProps = {
    names: QueryResult<RequirementName[]>;
    picked: readonly PickedName[];
    onChange: (picked: PickedName[]) => void;
    /** Already on the patient, so there is nothing to add. */
    hidden?: readonly string[];
};

/** The clinic's names to tick, and a way to type one that is not there yet. */
export function RequirementPicker({ names, picked, onChange, hidden = [] }: RequirementPickerProps) {
    const t = useT();
    const [query, setQuery] = useState('');
    const all = names.data ?? [];
    const offered = all.filter((row) => !hidden.includes(row.id));
    const { rows, addable } = pickerRows(offered, picked, query);
    const typed = addable ? pickedFrom(all, addable) : null;
    const canAdd = typed !== null && !(typed.id && hidden.includes(typed.id));

    function add(row: PickedName) {
        onChange(togglePicked(picked, row));
        setQuery('');
    }

    return (
        <>
            <SearchField
                variant="sheet"
                value={query}
                onChangeText={setQuery}
                placeholder="Search or type a new one"
                accessibilityLabel={t('Search or type a new requirement')}
                maxLength={MAX_REQUIREMENT_NAME}
                leading={<SearchIcon size={17} stroke={color.ink2} />}
                testID="requirement-search"
            />
            {names.error && !names.data ? (
                <View style={styles.failed}>
                    <Text variant="subhead" tone="due" style={styles.label}>
                        {describeError(names.error).title}
                    </Text>
                    <Button label="Try again" variant="text" size="md" onPress={names.refetch} />
                </View>
            ) : null}
            {rows.length > 0 || canAdd ? (
                <Card>
                    {rows.map((row, index) => (
                        <View key={row.name}>
                            {index > 0 ? <CardDivider /> : null}
                            <CheckBox
                                label={row.name}
                                checked={isPicked(picked, row.name)}
                                onPress={() => onChange(togglePicked(picked, row))}
                                testID={`requirement-pick-${index}`}
                            />
                        </View>
                    ))}
                    {typed && canAdd ? (
                        <>
                            {rows.length > 0 ? <CardDivider /> : null}
                            <Pressable
                                accessibilityRole="button"
                                onPress={() => add(typed)}
                                style={({ pressed }) => [styles.add, pressed && styles.pressed]}
                                testID="requirement-add-typed"
                            >
                                <View style={styles.plus}>
                                    <PlusIcon size={17} stroke={color.accent} />
                                </View>
                                <Text variant="body" weight="semibold" tone="accent" style={styles.label}>
                                    {t('Add “{name}” as a new one', { name: typed.name })}
                                </Text>
                            </Pressable>
                        </>
                    ) : null}
                </Card>
            ) : null}
            {typed && !canAdd ? (
                <Text variant="subhead" tone="muted">
                    {t('{name} is already on this patient’s list.', { name: typed.name })}
                </Text>
            ) : null}
            {names.data && rows.length === 0 && query === '' ? (
                <Text variant="subhead" tone="muted">
                    {t('Type the first one, such as a blood test, an X-ray or a consent form.')}
                </Text>
            ) : null}
        </>
    );
}

const styles = StyleSheet.create({
    failed: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
    add: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        minHeight: size.control,
        paddingHorizontal: space[3.5],
    },
    plus: { width: 22, alignItems: 'center' },
    label: { flex: 1 },
    pressed: { backgroundColor: color.surface2 },
});
