import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { localStoreLocked, setLockedStoreAside, unlockLocalStore } from '../api';
import { GLYPH } from '../components/domain';
import { Button, ConfirmSheet } from '../components/ui';
import { useT } from '../i18n';
import { GateLayout, gateStyles } from '../license/GateLayout';
import { color } from '../theme';
import { RecoveryCodeField } from './RecoveryCodeField';

/** Whether a clinic kept on this phone is there but its key is gone, rechecked on demand. */
export function useLocalStoreLock(local: boolean): { locked: boolean; recheck: () => void } {
    const [, setTick] = useState(0);
    const recheck = useCallback(() => setTick((n) => n + 1), []);
    let locked = false;
    if (local) {
        try {
            locked = localStoreLocked();
        } catch {
            // Any other failure is the store's own, and the app reports it where it reads.
        }
    }
    return { locked, recheck };
}

export function UnlockClinicScreen({ onOpened }: { onOpened: () => void }) {
    const t = useT();
    const [code, setCode] = useState('');
    const [problem, setProblem] = useState<string | null>(null);
    const [startingOver, setStartingOver] = useState(false);

    function unlock() {
        if (code.trim() === '') return;
        if (unlockLocalStore(code)) onOpened();
        else setProblem(t('That code does not open this clinic. Check each group.'));
    }

    return (
        <>
            <GateLayout
                clinicName={t('This phone')}
                tile={color.ink}
                glyph={<GLYPH.recoveryCode size={30} color={color.inverse} strokeWidth={1.8} />}
                title="Type the clinic's recovery code"
                body="This phone lost the key it opens the clinic with, so the recovery code you wrote down is needed once. Nothing was deleted."
                testID="unlock-clinic"
            >
                <RecoveryCodeField
                    value={code}
                    onChange={(next) => {
                        setCode(next);
                        if (problem) setProblem(null);
                    }}
                    onSubmit={unlock}
                    problem={problem}
                    testID="unlock-clinic-input"
                />
                <View style={gateStyles.actions}>
                    <Button
                        label="Open the clinic"
                        variant="accent"
                        size="lg"
                        block
                        disabled={code.trim() === ''}
                        onPress={unlock}
                        testID="unlock-clinic-open"
                    />
                    <Button
                        label="I don't have the code"
                        variant="ghost"
                        block
                        onPress={() => setStartingOver(true)}
                        testID="unlock-clinic-lost"
                    />
                </View>
            </GateLayout>
            <ConfirmSheet
                visible={startingOver}
                title="Start a new clinic on this phone?"
                body="The locked clinic stays on the phone, whole, and opens again if the code is found. The new clinic starts empty. Its Google Drive backups need their own code too."
                confirmLabel="Start a new clinic"
                destructive
                onConfirm={() => {
                    setLockedStoreAside();
                    setStartingOver(false);
                    onOpened();
                }}
                onCancel={() => setStartingOver(false)}
                testID="unlock-clinic-start-over"
            />
        </>
    );
}
