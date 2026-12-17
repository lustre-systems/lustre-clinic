import type { CopyVars } from '@lustre/shared';
import { classifyError } from '../api';
import { APPLY_REFUSED } from './license';

export function applyErrorText(
    error: unknown,
    clinicName: string,
    t: (copy: string, vars?: CopyVars) => string,
): string {
    const { kind, code } = classifyError(error);
    if (kind === 'offline' || kind === 'timeout')
        return t(
            "Couldn't confirm the license with the clinic computer. Check Settings → License, or try again.",
        );
    const refused = APPLY_REFUSED[code];
    return refused ? t(refused, { clinic: clinicName }) : t('Something went wrong. Try again.');
}
