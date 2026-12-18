import { groupLicenseCode, type LicenseStatus } from '@lustre/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CodeField } from '../components/domain';
import { Button } from '../components/ui';
import { useT } from '../i18n';
import { Pane } from '../screens/settings/components/Pane';
import { space, Text } from '../theme';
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
            <CodeField
                value={key}
                onChange={(next) => {
                    setKey(next);
                    if (problem) setProblem(null);
                }}
                onSubmit={() => void activate()}
                problem={problem}
                label="License key"
                placeholder={KEY_SHAPE}
                testID="license-key-input"
                errorTestID="license-key-error"
            />

            <Text variant="callout" tone="muted" style={styles.label}>
                {t(
                    "It's in the message we sent you, under the QR code. Capital letters and dashes don't matter.",
                )}
            </Text>
        </Pane>
    );
}

const styles = StyleSheet.create({
    label: { paddingHorizontal: space[1] },
    footer: { gap: space[2.5], paddingHorizontal: space[5] },
    quote: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space[1] },
});
