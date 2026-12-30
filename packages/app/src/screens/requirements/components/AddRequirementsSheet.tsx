import { useState } from 'react';
import { Button, Callout, Sheet } from '../../../components/ui';
import { useT } from '../../../i18n';
import { api, useLocalQuery } from '../../day/data';
import { describeError } from '../../day/errors';
import { type PickedName, toChoices } from '../choices';
import { useRequirementWrites } from '../useRequirementWrites';
import { RequirementPicker } from './RequirementPicker';

export type AddRequirementsSheetProps = {
    visible: boolean;
    patient: { id: string; name: string };
    /** The names already open for this patient. */
    hidden: readonly string[];
    onClose: () => void;
    onChanged: () => void;
};

export function AddRequirementsSheet({
    visible,
    patient,
    hidden,
    onClose,
    onChanged,
}: AddRequirementsSheetProps) {
    const t = useT();
    const [picked, setPicked] = useState<PickedName[]>([]);
    const names = useLocalQuery('requirement-names', api.requirementNames, { enabled: visible });
    const writes = useRequirementWrites();

    const [only] = picked;
    const label =
        picked.length === 1 && only
            ? t('Add {name}', { name: only.name })
            : picked.length > 1
              ? t('Add {count} requirements', { count: picked.length })
              : t('Add');

    function add() {
        const choices = toChoices(picked);
        writes.mutate(() => api.addRequirements(patient.id, choices), {
            onSuccess: () => {
                onChanged();
                onClose();
            },
        });
    }

    return (
        <Sheet
            visible={visible}
            onClose={onClose}
            dismissable={!writes.pending}
            title="Add requirements"
            subtitle={patient.name}
            testID="add-requirements"
            footer={
                <Button
                    label={label}
                    writes="edit"
                    block
                    disabled={picked.length === 0}
                    loading={writes.pending}
                    onPress={add}
                    testID="add-requirements-save"
                />
            }
        >
            <RequirementPicker names={names} picked={picked} onChange={setPicked} hidden={hidden} />
            {writes.error ? (
                <Callout tone="warning" title={describeError(writes.error).title}>
                    {describeError(writes.error).body ?? ''}
                </Callout>
            ) : null}
        </Sheet>
    );
}
