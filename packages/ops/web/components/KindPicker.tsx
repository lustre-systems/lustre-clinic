import type { DeployKind } from '../../server/deploy/kinds.ts';
import type { DeployPlan } from '../deployPlanQuery.ts';
import { KIND_LABELS } from './deployKinds.ts';

interface KindPickerProps {
    options: DeployPlan['options'];
    selected: DeployKind | null;
    onSelect: (kind: DeployKind) => void;
}

export function KindPicker({ options, selected, onSelect }: KindPickerProps) {
    return (
        <fieldset className="space-y-3">
            <legend className="sr-only">How the phones get it</legend>
            {options.map(({ kind, version, refusal }) => (
                <label key={kind} className={`flex gap-3 ${version ? 'cursor-pointer' : 'opacity-60'}`}>
                    <input
                        type="radio"
                        name="kind"
                        checked={kind === selected}
                        disabled={!version}
                        onChange={() => onSelect(kind)}
                        className="mt-1"
                    />
                    <span>
                        <span className="font-medium">{KIND_LABELS[kind].name}</span>
                        {version && <span className="text-muted tabular-nums"> {version}</span>}
                        <span className="block text-muted">{refusal ?? KIND_LABELS[kind].effect}</span>
                    </span>
                </label>
            ))}
        </fieldset>
    );
}
