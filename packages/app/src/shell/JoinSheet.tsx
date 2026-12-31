import type { Invitation } from '@lustre/shared';
import { grantCredential, trpcClient } from '../api';
import { ConfirmSheet, usePendingAction } from '../components/ui';
import type { ToastTone } from '../feedback';
import { useT } from '../i18n';
import { joinProblem, ROLE_NAME } from '../screens/settings';
import { enterTailnet } from '../tunnel';
import { clearPendingJoin, usePendingJoin } from './joinLink';

export function JoinSheet({
    offline,
    onDone,
}: {
    offline: boolean;
    onDone: (message: string, tone: ToastTone) => void;
}) {
    const t = useT();
    const join = usePendingJoin();

    const redeem = usePendingAction(async (join: Invitation) => {
        try {
            await enterTailnet(join);
            const granted = await trpcClient.device.redeem.mutate({ code: join.code });
            grantCredential(granted);
            onDone(t('This phone is now {role}', { role: t(ROLE_NAME[granted.role]) }), 'done');
        } catch (error) {
            onDone(joinProblem(error), 'problem');
        } finally {
            clearPendingJoin();
        }
    });

    return (
        <ConfirmSheet
            // Without a connection only a code that brings its own way in is any use.
            visible={join !== null && (!offline || join.tailnetKey !== null)}
            title="Use this role code?"
            body="Lustre was opened with a role code. Using it gives this phone the role it was made for."
            confirmLabel="Use code"
            loading={redeem.pending}
            onConfirm={() => join && redeem.run(join)}
            onCancel={clearPendingJoin}
            testID="join-sheet"
        />
    );
}
