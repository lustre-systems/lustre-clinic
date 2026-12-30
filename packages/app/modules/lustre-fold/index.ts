import { requireOptionalNativeModule } from 'expo';

interface LustreFoldNative {
    uncover(): void;
}

const native = requireOptionalNativeModule<LustreFoldNative>('LustreFold');

export function uncoverFold(): void {
    native?.uncover();
}
