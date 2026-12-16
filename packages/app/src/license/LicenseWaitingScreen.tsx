// biome-ignore lint/style/noRestrictedImports: a one-second `setInterval` drives the countdown to the next check
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GLYPH } from '../components/domain';
import { Button, Dot } from '../components/ui';
import { useT } from '../i18n';
import { color, space, Text } from '../theme';
import { GateLayout, gateStyles } from './GateLayout';
import { useLicenseStatus, WAITING_CHECK_MS } from './useLicense';

export function secondsToNextCheck(checkedAt: number, now: number): number {
    return Math.max(0, Math.ceil((checkedAt + WAITING_CHECK_MS - now) / 1000));
}

export function LicenseWaitingScreen({ clinicName }: { clinicName: string }) {
    const t = useT();
    const status = useLicenseStatus();
    const [now, setNow] = useState(Date.now);

    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, []);

    const seconds = secondsToNextCheck(status.dataUpdatedAt, now);

    return (
        <GateLayout
            clinicName={clinicName}
            tile={color.dueSoft}
            glyph={<GLYPH.waiting size={30} color={color.dueText} strokeWidth={1.8} />}
            title="Waiting for the doctor"
            body="The clinic's license needs activating on the doctor's phone. This screen opens the app by itself as soon as it's done."
            testID="license-waiting"
            footer={
                <Text variant="subhead" tone="muted" style={styles.footer}>
                    {t("Your records are safe on the clinic's server.")}
                </Text>
            }
        >
            <View style={[gateStyles.card, styles.check]}>
                <Dot tone="due" pulse={status.isFetching} />
                <Text variant="callout" tone="ink2" style={styles.checkText}>
                    {status.isFetching || seconds === 0
                        ? t('Checking now…')
                        : t('Checking again in {seconds} seconds', { seconds })}
                </Text>
                <Button
                    label="Check now"
                    variant="ghost"
                    size="md"
                    loading={status.isFetching}
                    onPress={() => void status.refetch()}
                    testID="license-check-now"
                />
            </View>
        </GateLayout>
    );
}

const styles = StyleSheet.create({
    check: { paddingVertical: space[2], paddingStart: space[3.5], paddingEnd: space[2] },
    checkText: { flex: 1 },
    footer: { textAlign: 'center' },
});
