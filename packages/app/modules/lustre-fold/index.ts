import { requireOptionalNativeModule } from 'expo';

interface LustreFoldNative {
    currentCover(): number;
    uncover(cover: number): void;
}

const native = requireOptionalNativeModule<LustreFoldNative>('LustreFold');

/** Every fold puts up a cover with a number of its own. */
export function currentFoldCover(): number {
    return native?.currentCover() ?? 0;
}

/** Does nothing if another fold has put up a newer cover since. */
export function uncoverFold(cover: number): void {
    native?.uncover(cover);
}
