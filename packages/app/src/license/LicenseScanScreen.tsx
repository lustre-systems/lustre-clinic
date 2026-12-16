import { type LicenseStatus, normalizeLicenseCode } from '@lustre/shared';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { QrScanner } from '../components/domain';
import { Button, Callout } from '../components/ui';
import { useT } from '../i18n';
import { Pane } from '../screens/settings/components/Pane';
import { space, Text } from '../theme';
import { applyErrorText } from './applyError';
import { useApplyLicense } from './useLicense';

export function LicenseScanScreen({
    clinicName,
    onBack,
    onApplied,
}: {
    clinicName: string;
    onBack: () => void;
    onApplied: (status: LicenseStatus) => void;
}) {
    const t = useT();
    const apply = useApplyLicense();
    const [problem, setProblem] = useState<string | null>(null);
    const [scanning, setScanning] = useState(true);
    const latched = useRef(false);

    async function scanned(data: string) {
        if (latched.current) return;
        latched.current = true;
        setScanning(false);
        if (!normalizeLicenseCode(data)) {
            setProblem(t('That is not a Lustre license code.'));
            return;
        }
        try {
            onApplied(await apply.mutateAsync({ code: data }));
        } catch (error) {
            setProblem(applyErrorText(error, clinicName, t));
        }
    }

    function again() {
        latched.current = false;
        setProblem(null);
        setScanning(true);
    }

    return (
        <Pane title="Scan license code" onBack={onBack} testID="license-scan-pane">
            <Text variant="subhead" tone="muted">
                {t('Hold the QR code from the message we sent you inside the frame.')}
            </Text>

            <QrScanner active={scanning} onScanned={(data) => void scanned(data)} testID="license-camera" />

            {apply.isPending ? (
                <Text variant="subhead" tone="muted" style={styles.status}>
                    {t('Checking the code…')}
                </Text>
            ) : null}

            {problem ? (
                <View style={styles.problem}>
                    <Callout tone="warning">{problem}</Callout>
                    <Button label="Scan again" size="lg" block onPress={again} testID="license-scan-again" />
                </View>
            ) : null}
        </Pane>
    );
}

const styles = StyleSheet.create({
    problem: { gap: space[3], marginTop: space[4] },
    status: { marginTop: space[3], textAlign: 'center' },
});
