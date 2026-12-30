import { AppState } from 'react-native';
import { type Cue, soundCue } from '../../modules/lustre-cue';

const REPEAT_MS = 300;

let last: { cue: Cue; at: number } | null = null;

export function playCue(cue: Cue): void {
    // A reminder is marked sent while WhatsApp is on screen.
    if (AppState.currentState !== 'active') return;

    // One failure can reach here twice: from the write itself, and from the toast that explains it.
    const now = Date.now();
    if (last !== null && last.cue === cue && now - last.at < REPEAT_MS) return;
    last = { cue, at: now };
    soundCue(cue);
}
