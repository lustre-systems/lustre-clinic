import { StyleSheet, TextInput, View } from 'react-native';
import { useT } from '../../i18n';
import { border, color, font, radius, space, Text } from '../../theme';
import { GLYPH } from './icons';

/** A typed code (a license key, a recovery code): mono, capitals, no autocorrect, and what is wrong with it. */
export function CodeField({
    value,
    onChange,
    onSubmit,
    problem,
    label,
    placeholder,
    testID,
    errorTestID,
}: {
    value: string;
    onChange: (next: string) => void;
    onSubmit: () => void;
    problem: string | null;
    label: string;
    placeholder: string;
    testID?: string;
    errorTestID?: string;
}) {
    const t = useT();
    return (
        <View style={styles.field}>
            <Text variant="subhead" weight="semibold" tone="ink2" style={styles.label}>
                {t(label)}
            </Text>
            <TextInput
                value={value}
                onChangeText={onChange}
                onSubmitEditing={onSubmit}
                accessibilityLabel={t(label)}
                placeholder={placeholder}
                placeholderTextColor={color.inkFaint}
                autoCapitalize="characters"
                autoCorrect={false}
                autoComplete="off"
                spellCheck={false}
                returnKeyType="go"
                multiline
                submitBehavior="blurAndSubmit"
                style={[styles.input, problem ? styles.inputError : null]}
                testID={testID}
            />
            {problem ? (
                <View style={styles.problem} accessibilityLiveRegion="polite">
                    <GLYPH.info size={16} color={color.dangerText} strokeWidth={2} />
                    <Text variant="callout" style={styles.problemText} testID={errorTestID}>
                        {problem}
                    </Text>
                </View>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    field: { gap: space[2] },
    label: { paddingHorizontal: space[1] },
    input: {
        minHeight: 56,
        paddingVertical: space[3],
        borderRadius: radius.lg,
        borderWidth: border.thick,
        borderColor: color.outline,
        backgroundColor: color.surface,
        paddingHorizontal: space[4],
        fontFamily: font.mono.medium,
        fontSize: 19,
        letterSpacing: 1,
        color: color.ink,
    },
    inputError: { borderColor: color.danger },
    problem: { flexDirection: 'row', gap: space[2], paddingHorizontal: space[1], paddingTop: space[0.5] },
    problemText: { flex: 1, color: color.dangerText },
});
