import { StyleSheet, View } from 'react-native';
import { CodeField } from '../components/domain';
import { border, color, radius, space, Text } from '../theme';

const CODE_SHAPE = 'XXXX-XXXX-XXXX-XXXX-XXXX-XXXX';

export function RecoveryCodeField({
    label = 'Recovery code',
    placeholder = CODE_SHAPE,
    testID,
    ...rest
}: {
    value: string;
    onChange: (next: string) => void;
    onSubmit: () => void;
    problem: string | null;
    label?: string;
    placeholder?: string;
    testID?: string;
}) {
    return (
        <CodeField
            {...rest}
            label={label}
            placeholder={placeholder}
            testID={testID}
            errorTestID={testID ? `${testID}-error` : undefined}
        />
    );
}

export function RecoveryCodeDisplay({ code, testID }: { code: string; testID?: string }) {
    return (
        <View style={styles.display} testID={testID}>
            {code.split('-').map((group, index) => (
                <Text
                    // biome-ignore lint/suspicious/noArrayIndexKey: the groups are fixed in place
                    key={index}
                    variant="title"
                    weight="semibold"
                    script="mono"
                    style={styles.group}
                >
                    {group}
                </Text>
            ))}
        </View>
    );
}

const styles = StyleSheet.create({
    // Always left to right: the code reads the same on paper in either language.
    display: {
        direction: 'ltr',
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        gap: space[3],
        paddingVertical: space[4],
        paddingHorizontal: space[3],
        borderRadius: radius.lg,
        borderWidth: border.thick,
        borderColor: color.outline,
        backgroundColor: color.surface,
    },
    group: { letterSpacing: 2 },
});
