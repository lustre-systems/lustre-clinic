import { forceEffect } from './deployKinds.ts';
import { Switch } from './Switch.tsx';

interface ForceSwitchProps {
    apk: boolean;
    force: boolean;
    onChange: (force: boolean) => void;
}

export function ForceSwitch({ apk, force, onChange }: ForceSwitchProps) {
    return <Switch label="Force it" note={forceEffect({ apk, force })} on={force} onChange={onChange} />;
}
