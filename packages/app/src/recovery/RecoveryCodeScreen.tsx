import { RECOVERY_CODE_GROUPS, recoveryCodeGroup } from '@lustre/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { confirmVault, readVault, useRecoveryCodeOwed } from '../api';
import { Button, Callout } from '../components/ui';
import { useT } from '../i18n';
import { Pane } from '../screens/settings/components/Pane';
import { space, Text } from '../theme';
import { confirmDeviceOwner } from './deviceUnlock';
import { RecoveryCodeDisplay, RecoveryCodeField } from './RecoveryCodeField';

type Step = 'hidden' | 'shown' | 'check';

const GROUP_SHAPE = 'XXXX';

// Any group but the first, so the check is not just the start of the code still on screen.
function pickGroup(): number {
    return 2 + Math.floor(Math.random() * (RECOVERY_CODE_GROUPS - 1));
}

export function RecoveryCodeScreen({ onBack }: { onBack: () => void }) {
    const t = useT();
    const insets = useSafeAreaInsets();
    const owed = useRecoveryCodeOwed();
    const code = readVault()?.code ?? null;
    // Until the doctor confirms it, the code is shown as is: they have to be able to write it down.
    const [step, setStep] = useState<Step>(owed ? 'shown' : 'hidden');
    const [group] = useState(pickGroup);
    const [typed, setTyped] = useState('');
    const [problem, setProblem] = useState<string | null>(null);
    const [unlocking, setUnlocking] = useState(false);

    async function reveal() {
        setUnlocking(true);
        try {
            if (await confirmDeviceOwner(t('Unlock to see the recovery code'))) setStep('shown');
        } finally {
            setUnlocking(false);
        }
    }

    function check() {
        if (!code || typed.trim() === '') return;
        if (recoveryCodeGroup(typed, 1) !== recoveryCodeGroup(code, group)) {
            setProblem(t('That is not group {group} of the code. Check what you wrote down.', { group }));
            return;
        }
        confirmVault();
        onBack();
    }

    if (!code) {
        return (
            <Pane title="Recovery code" onBack={onBack} testID="recovery-code-pane">
                <Text variant="body" tone="muted">
                    {t('This clinic has no recovery code yet. It is made when the clinic first opens.')}
                </Text>
            </Pane>
        );
    }

    return (
        <Pane
            title="Recovery code"
            onBack={onBack}
            testID="recovery-code-pane"
            footer={
                <View style={[styles.footer, { paddingBottom: space[7] + insets.bottom }]}>
                    <StepButtons
                        step={step}
                        owed={owed}
                        unlocking={unlocking}
                        canConfirm={typed.trim() !== ''}
                        onReveal={() => void reveal()}
                        onWritten={() => setStep('check')}
                        onDone={onBack}
                        onConfirm={check}
                        onShowAgain={() => setStep('shown')}
                    />
                </View>
            }
        >
            <View style={styles.body}>
                {step === 'check' ? (
                    <>
                        <Text variant="body" tone="ink2">
                            {t(
                                'Type group {group} of the code from what you wrote down, to check it is right.',
                                {
                                    group,
                                },
                            )}
                        </Text>
                        <RecoveryCodeField
                            value={typed}
                            onChange={(next) => {
                                setTyped(next);
                                if (problem) setProblem(null);
                            }}
                            onSubmit={check}
                            problem={problem}
                            label={t('Group {group}', { group })}
                            placeholder={GROUP_SHAPE}
                            testID="recovery-code-check"
                        />
                    </>
                ) : (
                    <>
                        <Text variant="body" tone="ink2">
                            {t(
                                "The clinic's records on this phone and its Google Drive backups are locked with this code. Write it on paper and keep it away from the phone.",
                            )}
                        </Text>
                        {step === 'shown' ? (
                            <RecoveryCodeDisplay code={code} testID="recovery-code-value" />
                        ) : null}
                        <Callout tone="warning">
                            {t(
                                'Without it, a backup cannot be opened on a new phone. Lustre does not keep a copy, so it cannot be sent again.',
                            )}
                        </Callout>
                    </>
                )}
            </View>
        </Pane>
    );
}

function StepButtons({
    step,
    owed,
    unlocking,
    canConfirm,
    onReveal,
    onWritten,
    onDone,
    onConfirm,
    onShowAgain,
}: {
    step: Step;
    owed: boolean;
    unlocking: boolean;
    canConfirm: boolean;
    onReveal: () => void;
    onWritten: () => void;
    onDone: () => void;
    onConfirm: () => void;
    onShowAgain: () => void;
}) {
    if (step === 'hidden') {
        return (
            <Button
                label="Show the code"
                variant="accent"
                size="lg"
                block
                loading={unlocking}
                onPress={onReveal}
                testID="recovery-code-show"
            />
        );
    }
    if (step === 'check') {
        return (
            <View style={styles.buttons}>
                <Button
                    label="Confirm"
                    variant="accent"
                    size="lg"
                    block
                    disabled={!canConfirm}
                    onPress={onConfirm}
                    testID="recovery-code-confirm"
                />
                <Button label="Show the code again" variant="ghost" block onPress={onShowAgain} />
            </View>
        );
    }
    // Shown: the doctor who still owes the check goes on to it; one who has done it just closes.
    return owed ? (
        <Button
            label="I've written it down"
            variant="accent"
            size="lg"
            block
            onPress={onWritten}
            testID="recovery-code-written"
        />
    ) : (
        <Button label="Done" variant="accent" size="lg" block onPress={onDone} testID="recovery-code-done" />
    );
}

const styles = StyleSheet.create({
    body: { gap: space[4] },
    footer: { paddingHorizontal: space[5] },
    buttons: { gap: space[2] },
});
