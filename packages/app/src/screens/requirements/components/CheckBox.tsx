import { Pressable, StyleSheet, View } from 'react-native';
import { border, color, size, space, Text } from '../../../theme';
import { CheckIcon } from '../../day/components/icons';

export type CheckBoxProps = {
    label: string;
    checked: boolean;
    disabled?: boolean;
    onPress: () => void;
    testID?: string;
};

export function CheckBox({ label, checked, disabled = false, onPress, testID }: CheckBoxProps) {
    return (
        <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel={label}
            accessibilityState={{ checked, disabled }}
            disabled={disabled}
            onPress={onPress}
            testID={testID}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        >
            <View style={[styles.box, checked && styles.on]}>
                {checked ? <CheckIcon size={14} stroke={color.inverse} width={3} /> : null}
            </View>
            <Text variant="body" weight={checked ? 'semibold' : 'medium'} style={styles.label}>
                {label}
            </Text>
        </Pressable>
    );
}

const BOX = 22;

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        minHeight: size.control,
        paddingHorizontal: space[3.5],
    },
    box: {
        width: BOX,
        height: BOX,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: space[1.5],
        borderWidth: border.thick,
        borderColor: color.inkFaint,
    },
    on: { borderColor: color.ink, backgroundColor: color.ink },
    label: { flex: 1, paddingVertical: space[2] },
    pressed: { backgroundColor: color.surface2 },
});
