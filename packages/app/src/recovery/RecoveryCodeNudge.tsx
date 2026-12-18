import { useRecoveryCodeOwed } from '../api';
import { Banner, Button } from '../components/ui';
import { useT } from '../i18n';

/** Stays until the doctor has written the code down and typed part of it back: it cannot be snoozed. */
export function RecoveryCodeNudge({ onOpen }: { onOpen: () => void }) {
    const t = useT();
    const owed = useRecoveryCodeOwed();
    if (!owed) return null;
    return (
        <Banner
            tone="warning"
            message={t(
                "Write down the clinic's recovery code. Without it, its backups cannot be opened on another phone.",
            )}
            action={
                <Button
                    label="Show"
                    variant="text"
                    size="md"
                    onPress={onOpen}
                    testID="recovery-code-nudge-open"
                />
            }
        />
    );
}
