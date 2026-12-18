import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Sheet } from '../components/ui';
import { useT } from '../i18n';
import { space, Text } from '../theme';
import { RecoveryCodeField } from './RecoveryCodeField';

/**
 * Key it by the backup it asks about, so each ask starts with an empty field.
 * Asks for the recovery code of a backup this phone's own code does not open: the clinic's backup
 * restored on a new phone, or another clinic's. `wrong` says the last code tried did not open it.
 */
export function RecoveryCodePrompt({
    visible,
    wrong,
    busy,
    onSubmit,
    onClose,
}: {
    visible: boolean;
    wrong: boolean;
    busy: boolean;
    onSubmit: (code: string) => void;
    onClose: () => void;
}) {
    const t = useT();
    const [code, setCode] = useState('');
    // A refusal shows until the code is touched again. Parents key the prompt, so it opens empty.
    const [edited, setEdited] = useState(false);

    function submit() {
        if (busy || code.trim() === '') return;
        setEdited(false);
        onSubmit(code);
    }

    return (
        <Sheet
            visible={visible}
            onClose={onClose}
            title="Type the recovery code"
            subtitle="This backup is locked. It opens with the recovery code written down when the clinic was set up."
            testID="recovery-code-prompt"
            footer={
                <View style={styles.buttons}>
                    <Button
                        label="Open the backup"
                        variant="accent"
                        onPress={submit}
                        loading={busy}
                        disabled={code.trim() === ''}
                        block
                        testID="recovery-code-prompt-open"
                    />
                    <Button label="Cancel" variant="ghost" onPress={onClose} block />
                </View>
            }
        >
            <View style={styles.body}>
                <RecoveryCodeField
                    value={code}
                    onChange={(next) => {
                        setCode(next);
                        setEdited(true);
                    }}
                    onSubmit={submit}
                    problem={
                        wrong && !edited ? t('That code does not open this backup. Check each group.') : null
                    }
                    testID="recovery-code-prompt-input"
                />
                <Text variant="footnote" tone="muted">
                    {t("Capital letters and dashes don't matter.")}
                </Text>
            </View>
        </Sheet>
    );
}

const styles = StyleSheet.create({
    body: { gap: space[2] },
    buttons: { gap: space[1] },
});
