import { LicenseLockScreen } from './LicenseLockScreen';
import { LicenseWaitingScreen } from './LicenseWaitingScreen';
import { UpdateRequiredScreen } from './UpdateRequiredScreen';
import type { LicenseView } from './useLicense';

export function LicenseGateScreen({ license }: { license: LicenseView }) {
    const clinicName = license.status?.clinicName ?? '';
    if (license.gate === 'update') {
        return (
            <UpdateRequiredScreen
                clinicName={clinicName}
                app={license.app ?? ''}
                minApp={license.minApp ?? ''}
            />
        );
    }
    if (license.gate === 'lock') {
        return <LicenseLockScreen clinicName={clinicName} clinicId={license.status?.clinicId ?? ''} />;
    }
    if (license.gate === 'waiting') return <LicenseWaitingScreen clinicName={clinicName} />;
    return null;
}
