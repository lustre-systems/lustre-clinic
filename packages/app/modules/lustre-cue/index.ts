import { requireOptionalNativeModule } from 'expo';

export type Cue = 'done' | 'settled' | 'problem';

interface LustreCueNative {
    play(cue: Cue): void;
}

const native = requireOptionalNativeModule<LustreCueNative>('LustreCue');

export function soundCue(cue: Cue): void {
    native?.play(cue);
}
