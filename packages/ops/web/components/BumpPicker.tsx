import type { Release } from '../../server/deploy/kinds.ts';
import type { DeployPlan } from '../deployPlanQuery.ts';
import { CustomVersion } from './CustomVersion.tsx';
import { BUMP_LABELS } from './deployKinds.ts';

interface BumpPickerProps {
    options: DeployPlan['options'];
    selected: Release['bump'] | null;
    onSelect: (bump: Release['bump']) => void;
    typed: string;
    customRefusal: string | null;
    customDisabled: boolean;
    onType: (typed: string) => void;
}

export function BumpPicker(props: BumpPickerProps) {
    const { options, selected, onSelect, typed, customRefusal, customDisabled, onType } = props;
    return (
        <fieldset className="space-y-3">
            <legend className="sr-only">Version</legend>
            {options.map(({ bump, version, refusal }) => (
                <label key={bump} className={`flex gap-3 ${version ? 'cursor-pointer' : 'opacity-60'}`}>
                    <input
                        type="radio"
                        name="bump"
                        checked={bump === selected}
                        disabled={!version}
                        onChange={() => onSelect(bump)}
                        className="mt-1"
                    />
                    <span>
                        <span className="font-medium">{BUMP_LABELS[bump].name}</span>
                        {version && <span className="text-muted tabular-nums"> {version}</span>}
                        <span className="block text-muted">{refusal ?? BUMP_LABELS[bump].use}</span>
                    </span>
                </label>
            ))}
            <CustomVersion
                selected={selected === 'custom'}
                disabled={customDisabled}
                typed={typed}
                refusal={customRefusal}
                onSelect={() => onSelect('custom')}
                onType={onType}
            />
        </fieldset>
    );
}
