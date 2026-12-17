import { useSyncExternalStore } from 'react';

export type PausedWrite = 'booking' | 'checkIn' | 'payment' | 'edit';

export const PAUSED_REASON: Record<PausedWrite, string> = {
    booking: 'Booking is paused until the license is extended.',
    checkIn: 'Check-ins are paused until the license is extended.',
    payment: 'Payments are paused until the license is extended.',
    edit: 'Changes are paused until the license is extended.',
};

// A module store, not context: bottom sheets render through a portal that drops context.
let paused = false;
let blocked: (reason: string) => void = () => undefined;
const listeners = new Set<() => void>();

export function setWritesPaused(next: boolean, onBlocked: (reason: string) => void): void {
    blocked = onBlocked;
    if (next === paused) return;
    paused = next;
    for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

export function useWritesPaused(): boolean {
    return useSyncExternalStore(subscribe, () => paused);
}

export function noteBlockedWrite(write: PausedWrite): void {
    blocked(PAUSED_REASON[write]);
}

export function writesPausedNow(): boolean {
    return paused;
}
