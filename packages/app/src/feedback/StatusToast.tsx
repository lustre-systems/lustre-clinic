import { Toast } from '../components/ui';
import { color } from '../theme';
import { DrawnMark } from './DrawnMark';
import type { ToastState, ToastTone } from './useToast';

const MARK_SIZE = 24;
const MARK_DELAY_MS = 80;

export type StatusToastProps = {
    toast: ToastState;
    onDismiss: () => void;
    offset?: number;
    testID?: string;
};

export function StatusToast({ toast, onDismiss, offset, testID }: StatusToastProps) {
    return (
        <Toast
            visible={toast.visible}
            message={toast.message}
            mark={<ToastMark key={toast.seq} tone={toast.tone} />}
            onDismiss={onDismiss}
            offset={offset}
            testID={testID}
        />
    );
}

export function ToastMark({ tone }: { tone: ToastTone }) {
    if (tone === 'note') return null;
    const done = tone === 'done';
    return (
        <DrawnMark
            shape={done ? 'check' : 'alert'}
            size={MARK_SIZE}
            stroke={done ? color.successOnDark : color.dueOnDark}
            fill={done ? color.successOnDarkSoft : color.dueOnDarkSoft}
            delay={MARK_DELAY_MS}
        />
    );
}
