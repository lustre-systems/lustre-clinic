/**
 * Asks for the phone's own PIN, pattern or fingerprint before the recovery code is shown again.
 * A phone with no screen lock has nothing to ask for, so it is shown straight away.
 */
export async function confirmDeviceOwner(prompt: string): Promise<boolean> {
    const auth = require('expo-local-authentication') as typeof import('expo-local-authentication');
    try {
        if ((await auth.getEnrolledLevelAsync()) === auth.SecurityLevel.NONE) return true;
        const result = await auth.authenticateAsync({ promptMessage: prompt, disableDeviceFallback: false });
        return result.success;
    } catch {
        return false;
    }
}
