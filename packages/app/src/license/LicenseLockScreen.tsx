import Constants from 'expo-constants';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { GLYPH } from '../components/domain';
import { Button, PushView, useHardwareBack } from '../components/ui';
import { useT } from '../i18n';
import { color, Text } from '../theme';
import { GateLayout, gateStyles } from './GateLayout';
import { LicenseKeyScreen } from './LicenseKeyScreen';
import { LicenseScanScreen } from './LicenseScanScreen';

type Step = 'lock' | 'scan' | 'key';

const SUPPORT = supportNumber();

function supportNumber(): string | null {
    const value = (Constants.expoConfig?.extra as { supportWhatsApp?: unknown } | undefined)?.supportWhatsApp;
    return typeof value === 'string' && value.length > 0 ? value : null;
}

export function LicenseLockScreen({ clinicName, clinicId }: { clinicName: string; clinicId: string }) {
    const [step, setStep] = useState<Step>('lock');
    useHardwareBack(true, () => {
        if (step !== 'lock') setStep('lock');
        return true;
    });

    const close = () => setStep('lock');

    return (
        <View style={styles.root}>
            <GateLayout
                clinicName={clinicName}
                tile={color.ink}
                glyph={<GLYPH.lock size={30} color={color.inverse} strokeWidth={1.8} />}
                title="Activate the clinic's license"
                body="Scan the license code we sent you to keep using the app. Your records are safe on the clinic's server. Nothing was deleted."
                testID="license-lock"
                footer={SUPPORT ? <SupportCard number={SUPPORT} /> : null}
            >
                <View style={gateStyles.actions}>
                    <Button
                        label="Scan license code"
                        variant="accent"
                        size="lg"
                        block
                        icon={<GLYPH.scanCode size={20} color={color.inverse} strokeWidth={1.8} />}
                        onPress={() => setStep('scan')}
                        testID="license-scan"
                    />
                    <Button
                        label="Type the key instead"
                        variant="text"
                        size="md"
                        style={styles.secondary}
                        onPress={() => setStep('key')}
                        testID="license-type-key"
                    />
                </View>
            </GateLayout>

            <PushView visible={step === 'scan'} testID="license-scan-view">
                <LicenseScanScreen clinicName={clinicName} onBack={close} onApplied={close} />
            </PushView>
            <PushView visible={step === 'key'} testID="license-key-view">
                <LicenseKeyScreen
                    clinicId={clinicId}
                    clinicName={clinicName}
                    onBack={close}
                    onApplied={close}
                />
            </PushView>
        </View>
    );
}

function SupportCard({ number }: { number: string }) {
    const t = useT();
    return (
        <Pressable
            accessibilityRole="link"
            onPress={() => void Linking.openURL(`https://wa.me/${number}`)}
            style={({ pressed }) => [gateStyles.card, pressed && styles.pressed]}
            testID="license-support"
        >
            <GLYPH.chat size={20} color={color.wa} strokeWidth={1.8} />
            <View style={styles.supportText}>
                <Text variant="callout" weight="semibold">
                    {t('No license code?')}
                </Text>
                <Text variant="subhead" tone="muted">
                    {t('Message Lustre on WhatsApp · {number}', { number: `+${number}` })}
                </Text>
            </View>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1 },
    secondary: { alignSelf: 'center' },
    supportText: { flex: 1, gap: 1 },
    pressed: { opacity: 0.72 },
});
