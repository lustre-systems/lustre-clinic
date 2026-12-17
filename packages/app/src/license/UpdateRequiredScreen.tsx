import * as Application from 'expo-application';
import { Linking, StyleSheet, View } from 'react-native';
import { GLYPH } from '../components/domain';
import { Button } from '../components/ui';
import { useT } from '../i18n';
import { useApkUpdate } from '../screens/settings/data/appUpdate';
import { color, radius, size, space, Text } from '../theme';
import { GateLayout } from './GateLayout';

const PLAY = 'https://play.google.com/store/apps/details?id=';

export function UpdateRequiredScreen({
    clinicName,
    app,
    minApp,
}: {
    clinicName: string;
    app: string;
    minApp: string;
}) {
    const t = useT();
    const apk = useApkUpdate();

    function update() {
        const url = apk?.url ?? `${PLAY}${Application.applicationId ?? 'com.lustre.clinic'}`;
        void Linking.openURL(url);
    }

    return (
        <GateLayout
            clinicName={clinicName}
            tile={color.accentSoft}
            glyph={<GLYPH.update size={30} color={color.accentText} strokeWidth={1.8} />}
            title="Update the app to keep going"
            body="The clinic's server was updated and needs a newer version of the app on this phone. Your records are safe."
            testID="license-update-required"
            footer={
                <Text variant="subhead" tone="muted" style={styles.footer}>
                    {t("Opens Google Play, or installs the update from the clinic's server.")}
                </Text>
            }
        >
            <View style={styles.versions}>
                <View style={[styles.row, styles.divided]}>
                    <Text variant="callout" tone="muted">
                        {t('This phone')}
                    </Text>
                    <Text variant="callout" tone="danger" script="mono">
                        {app}
                    </Text>
                </View>
                <View style={styles.row}>
                    <Text variant="callout" tone="muted">
                        {t('Needed')}
                    </Text>
                    <Text variant="callout" script="mono">
                        {t('{version} or newer', { version: minApp })}
                    </Text>
                </View>
            </View>
            <Button
                label="Update now"
                variant="accent"
                size="lg"
                block
                onPress={update}
                testID="license-update-now"
            />
        </GateLayout>
    );
}

const styles = StyleSheet.create({
    versions: { borderRadius: radius.lg, backgroundColor: color.surface, paddingHorizontal: space[4] },
    row: {
        minHeight: size.row,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    divided: { borderBottomWidth: 1, borderBottomColor: color.hair },
    footer: { textAlign: 'center' },
});
