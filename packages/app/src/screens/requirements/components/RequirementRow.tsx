import { StyleSheet, View } from 'react-native';
import { Button } from '../../../components/ui';
import { color, space, Text } from '../../../theme';
import { CheckIcon } from '../../day/components/icons';
import type { Requirement } from '../../day/data';
import { stateLine } from '../copy';

export type RequirementRowProps = {
    requirement: Requirement;
    writing: boolean;
    onDone: () => void;
};

/** One that is not done yet, on the visit it is for. */
export function RequirementRow({ requirement, writing, onDone }: RequirementRowProps) {
    return (
        <View style={styles.row} testID={`requirement-${requirement.id}`}>
            <View style={styles.text}>
                <Text variant="callout" weight="semibold">
                    {requirement.name}
                </Text>
                <Text variant="footnote" weight="semibold" tone="dueText">
                    {stateLine(requirement)}
                </Text>
            </View>
            <Button
                label="Mark done"
                writes="edit"
                variant="inverse"
                size="md"
                icon={<CheckIcon size={14} stroke={color.ink} />}
                disabled={writing}
                onPress={onDone}
                style={styles.done}
                testID={`requirement-done-${requirement.id}`}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
    text: { flex: 1, minWidth: 0, gap: space[0.5] },
    done: { alignSelf: 'center', paddingHorizontal: space[3.5] },
});
