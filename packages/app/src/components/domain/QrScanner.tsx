import { CameraView, useCameraPermissions } from 'expo-camera';
// biome-ignore lint/style/noRestrictedImports: re-reads the camera permission when the user comes back from Android settings
import { useEffect } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { useT } from '../../i18n';
import { color, radius, space } from '../../theme';
import { Button, Callout } from '../ui';

export type QrScannerProps = {
    active: boolean;
    onScanned: (data: string) => void;
    testID?: string;
};

export function QrScanner({ active, onScanned, testID = 'scan-camera' }: QrScannerProps) {
    const t = useT();
    const [permission, requestPermission, getPermission] = useCameraPermissions();

    useEffect(() => {
        const sub = AppState.addEventListener('change', (state) => {
            if (state === 'active') void getPermission();
        });
        return () => sub.remove();
    }, [getPermission]);

    if (!permission) return null;

    if (!permission.granted) {
        return (
            <View style={styles.blocked}>
                <Callout tone="warning" title="The camera is off">
                    {t(
                        permission.canAskAgain
                            ? 'Lustre needs the camera to read the code.'
                            : 'Turn the camera on for Lustre in Android settings, then come back.',
                    )}
                </Callout>
                {permission.canAskAgain ? (
                    <Button
                        label="Allow the camera"
                        size="lg"
                        block
                        onPress={() => void requestPermission()}
                        testID="scan-allow-camera"
                    />
                ) : null}
            </View>
        );
    }

    return (
        <View style={styles.viewfinder}>
            <CameraView
                style={styles.camera}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={active ? ({ data }) => onScanned(data) : undefined}
                testID={testID}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    blocked: { gap: space[3], marginTop: space[4] },
    viewfinder: {
        marginTop: space[4],
        aspectRatio: 1,
        borderRadius: radius.xl2,
        overflow: 'hidden',
        backgroundColor: color.inkDeep,
    },
    camera: { flex: 1 },
});
