import { ERROR_CODE, invitationOf, localizeCopy, ROLES, type Role } from '@lustre/shared';
import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { BUILD_VARIANT, becomeInDemo, grantCredential, picksDevRole, useDemoMode, useTRPC } from '../../api';
import { QrScanner } from '../../components/domain';
import { Button, Callout, usePendingAction } from '../../components/ui';
import { useT } from '../../i18n';
import { getLocale } from '../../i18n/runtime';
import { space, Text } from '../../theme';
import { enterTailnet, NOT_LET_IN, TailnetRefusedError } from '../../tunnel';
import { Pane } from './components/Pane';
import { errorText } from './data/errors';

export const ROLE_NAME: Record<Role, string> = { admin: 'Admin', doctor: 'Doctor', secretary: 'Secretary' };

export const REFUSED = {
    [ERROR_CODE.GRANT_INVALID]: 'This code was not made by this clinic’s server.',
    [ERROR_CODE.GRANT_EXPIRED]: 'This code has expired. Ask for a new one.',
    [ERROR_CODE.GRANT_USED]: 'This code has already been used on a phone. Ask for a new one.',
    [ERROR_CODE.GRANT_REVOKED]: 'This code was withdrawn. Ask for a new one.',
    [ERROR_CODE.LAST_ADMIN]: 'This is the clinic’s only admin phone. Make another phone an admin first.',
};

/** Why a role code did not work, in the reader's language. */
export function joinProblem(error: unknown): string {
    if (error instanceof TailnetRefusedError) return localizeCopy(getLocale(), NOT_LET_IN);
    return errorText(error, REFUSED);
}

const DEV_ROLES = picksDevRole(BUILD_VARIANT);

export type ScanCodeScreenProps = {
    onBack: () => void;
    onGranted: (role: Role) => void;
};

export function ScanCodeScreen({ onBack, onGranted }: ScanCodeScreenProps) {
    const t = useT();
    const trpc = useTRPC();
    const demo = useDemoMode();
    const [problem, setProblem] = useState<string | null>(null);
    const [scanning, setScanning] = useState(true);
    const latched = useRef(false);

    const redeem = useMutation(trpc.device.redeem.mutationOptions());
    const devRole = useMutation(trpc.device.devRole.mutationOptions());

    async function scanned(data: string) {
        if (latched.current) return;
        latched.current = true;
        setScanning(false);
        const invitation = invitationOf(data);
        if (!invitation) {
            setProblem(t('That is not a Lustre role code.'));
            return;
        }
        try {
            await enterTailnet(invitation);
            const granted = await redeem.mutateAsync({ code: invitation.code });
            grantCredential(granted);
            onGranted(granted.role);
        } catch (error) {
            setProblem(joinProblem(error));
        }
    }

    const become = usePendingAction(async (role: Role) => {
        await becomeInDemo(role);
        onGranted(role);
    });

    const pick = usePendingAction(async (role: Role) => {
        setProblem(null);
        try {
            const granted = await devRole.mutateAsync({ role });
            grantCredential(granted);
            onGranted(granted.role);
        } catch (error) {
            setProblem(errorText(error, REFUSED));
        }
    });

    function again() {
        latched.current = false;
        setProblem(null);
        setScanning(true);
    }

    return (
        <Pane title="Scan a role code" onBack={onBack} testID="scan-code-pane">
            <Text variant="subhead" tone="muted">
                {t(
                    'An admin makes a code for this phone in Settings → Phones & role codes. Hold it inside the frame.',
                )}
            </Text>

            {DEV_ROLES && !demo.enabled ? (
                <View style={styles.demo}>
                    <Callout tone="info" title="Dev build">
                        {t('Pick a role from the dev server, or scan a code below.')}
                    </Callout>
                    {ROLES.map((role) => (
                        <Button
                            key={role}
                            label={ROLE_NAME[role]}
                            variant="secondary"
                            size="lg"
                            block
                            loading={pick.pending}
                            onPress={() => pick.run(role)}
                            testID={`scan-dev-${role}`}
                        />
                    ))}
                </View>
            ) : null}

            {demo.enabled ? (
                <View style={styles.demo}>
                    <Callout tone="info" title="Demo mode">
                        {t('There is no second phone in the demo. Pick the role this phone should have.')}
                    </Callout>
                    {ROLES.map((role) => (
                        <Button
                            key={role}
                            label={ROLE_NAME[role]}
                            variant="secondary"
                            size="lg"
                            block
                            loading={become.pending}
                            onPress={() => become.run(role)}
                            testID={`scan-demo-${role}`}
                        />
                    ))}
                </View>
            ) : (
                <QrScanner active={scanning} onScanned={(data) => void scanned(data)} />
            )}

            {redeem.isPending ? (
                <Text variant="subhead" tone="muted" style={styles.status}>
                    {t('Checking the code…')}
                </Text>
            ) : null}

            {problem ? (
                <View style={styles.demo}>
                    <Callout tone="warning">{problem}</Callout>
                    <Button label="Scan again" size="lg" block onPress={again} testID="scan-again" />
                </View>
            ) : null}
        </Pane>
    );
}

const styles = StyleSheet.create({
    demo: { gap: space[3], marginTop: space[4] },
    status: { marginTop: space[3], textAlign: 'center' },
});
