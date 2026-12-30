import { useCallback, useState } from 'react';
import { playCue } from './cue';

/** `note` is for a word that is neither: a refusal, or an outcome already shown. It stays silent. */
export type ToastTone = 'done' | 'problem' | 'note';

export interface ToastState {
    visible: boolean;
    message: string;
    tone: ToastTone;
    seq: number;
}

const NOTHING: ToastState = { visible: false, message: '', tone: 'note', seq: 0 };

export function useToast() {
    const [toast, setToast] = useState(NOTHING);

    const showToast = useCallback((message: string, tone: ToastTone = 'done') => {
        setToast((current) => ({ visible: true, message, tone, seq: current.seq + 1 }));
        if (tone !== 'note') playCue(tone);
    }, []);

    const hideToast = useCallback(() => {
        setToast((current) => ({ ...current, visible: false }));
    }, []);

    return { toast, showToast, hideToast };
}
