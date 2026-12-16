import { groupLicenseCode, type LicenseStatus } from '@lustre/shared';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GLYPH } from '../components/domain';
import { Button } from '../components/ui';
import { useT } from '../i18n';
import { Pane } from '../screens/settings/components/Pane';
import { border, color, font, radius, space, Text } from '../theme';
import { applyErrorText } from './applyError';
import { useApplyLicense } from './useLicense';

const KEY_SHAPE = groupLicenseCode('X'.repeat(12));

export function LicenseKeyScreen({
    clinicId,
    clinicName,
    onBack,
    onApplied,
}: {
    clinicId: string;
    clinicName: string;
    onBack: () => void;
    onApplied: (status: LicenseStatus) => void;
}) {
    const t = useT();
    const apply = useApplyLicense();
    const insets = useSafeAreaInsets();
    const [key, setKey] = useState('');
    const [problem, setProblem] = useState<string | null>(null);

    async function activate() {
        if (apply.isPending || key.trim() === '') return;
        setProblem(null);
        try {
            onApplied(await apply.mutateAsync({ code: key }));
        } catch (error) {
            setProblem(applyErrorText(error, clinicName, t));
        }
    }

    return (
        <Pane
            title="Type the license key"
            onBack={onBack}
            testID="license-key-pane"
            footer={
                <View style={[styles.footer, { paddingBottom: space[7] + insets.bottom }]}>
                    <View style={styles.quote}>
                        <Text variant="subhead" tone="muted">
                            {t('Clinic ID to quote')}
                        </Text>
                        <Text variant="subhead" tone="ink2" script="mono" selectable>
                            {clinicId}
                        </Text>
                    </View>
                    <Button
                        label="Activate"
                        variant="accent"
                        size="lg"
                        block
                        loading={apply.isPending}
                        disabled={key.trim() === ''}
                        onPress={() => void activate()}
                        testID="license-key-activate"
                    />
                </View>
            }
        >
            <View style={styles.field}>
                <Text variant="subhead" weight="semibold" tone="ink2" style={styles.label}>
                    {t('License key')}
                </Text>
                <TextInput
                    value={key}
                    onChangeText={(next) => {
                        setKey(next);
                        if (problem) setProblem(null);
                    }}
                    onSubmitEditing={() => void activate()}
                    accessibilityLabel={t('License key')}
                    placeholder={KEY_SHAPE}
                    placeholderTextColor={color.inkFaint}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    autoComplete="off"
                    spellCheck={false}
                    returnKeyType="go"
                    multiline
                    submitBehavior="blurAndSubmit"
                    style={[styles.input, problem ? styles.inputError : null]}
                    testID="license-key-input"
                />
                {problem ? (
                    <View style={styles.problem} accessibilityLiveRegion="polite">
                        <GLYPH.info size={16} color={color.dangerText} strokeWidth={2} />
                        <Text variant="callout" style={styles.problemText} testID="license-key-error">
                            {problem}
                        </Text>
                    </View>
                ) : null}
            </View>

            <Text variant="callout" tone="muted" style={styles.label}>
                {t(
                    "It's in the message we sent you, under the QR code. Capital letters and dashes don't matter.",
                )}
            </Text>
        </Pane>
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
    footer: { gap: space[2.5], paddingHorizontal: space[5] },
    quote: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space[1] },
});
