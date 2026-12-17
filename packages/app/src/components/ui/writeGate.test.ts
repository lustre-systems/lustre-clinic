import { describe, expect, it } from 'bun:test';
import { noteBlockedWrite, PAUSED_REASON, setWritesPaused, writesPausedNow } from './writeGate';

describe('write gate', () => {
    it('says why a write was refused while paused', () => {
        const said: string[] = [];
        setWritesPaused(true, (reason) => said.push(reason));
        expect(writesPausedNow()).toBe(true);
        noteBlockedWrite('booking');
        noteBlockedWrite('payment');
        expect(said).toEqual([PAUSED_REASON.booking, PAUSED_REASON.payment]);

        setWritesPaused(false, (reason) => said.push(reason));
        expect(writesPausedNow()).toBe(false);
    });
});
