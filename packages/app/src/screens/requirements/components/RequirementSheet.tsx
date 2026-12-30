import { MAX_REQUIREMENT_NOTE } from '@lustre/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Callout, ConfirmSheet, Sheet, TextField } from '../../../components/ui';
import { useT } from '../../../i18n';
import { color, radius, space, Text } from '../../../theme';
import { CheckIcon } from '../../day/components/icons';
import { api, type PatientRequirement } from '../../day/data';
import { describeError } from '../../day/errors';
import { historyOf } from '../copy';
import { useRequirementWrites } from '../useRequirementWrites';

export type RequirementSheetProps = {
    visible: boolean;
    requirement: PatientRequirement;
    patientName: string;
    onClose: () => void;
    onChanged: () => void;
};

/** One requirement: what happened to it so far, its result, and the way to finish or remove it. */
export function RequirementSheet({
    visible,
    requirement,
    patientName,
    onClose,
    onChanged,
}: RequirementSheetProps) {
    const t = useT();
    const [note, setNote] = useState(requirement.note ?? '');
    const [removing, setRemoving] = useState(false);
    const writes = useRequirementWrites();

    const { id, name, procedureName } = requirement;
    const done = requirement.status === 'done';
    const noteChanged = note.trim() !== (requirement.note ?? '');
    const before = procedureName
        ? t('{patient} · before {procedure}', { patient: patientName, procedure: procedureName })
        : t('{patient} · before the next visit', { patient: patientName });

    function write(job: () => Promise<void>) {
        writes.mutate(job, {
            onSuccess: () => {
                setRemoving(false);
                onChanged();
                onClose();
            },
            onError: () => setRemoving(false),
        });
    }

    return (
        <>
            <Sheet
                visible={visible}
                onClose={onClose}
                dismissable={!writes.pending}
                title={name}
                subtitle={before}
                testID="requirement-sheet"
                footer={
                    <>
                        <Button
                            label={done ? 'Save note' : 'Mark done'}
                            writes="edit"
                            block
                            icon={done ? undefined : <CheckIcon size={18} stroke={color.inverse} />}
                            disabled={done && !noteChanged}
                            loading={writes.pending}
                            onPress={() => write(() => api.markRequirementsDone([id], note.trim() || null))}
                            testID="requirement-mark-done"
                        />
                        <Button
                            label={done ? 'Not done after all' : 'Remove'}
                            writes="edit"
                            variant={done ? 'text' : 'dangerText'}
                            block
                            disabled={writes.pending}
                            onPress={() =>
                                done ? write(() => api.undoRequirementsDone([id])) : setRemoving(true)
                            }
                            testID={done ? 'requirement-undo-done' : 'requirement-remove'}
                        />
                    </>
                }
            >
                <View style={styles.history}>
                    {historyOf(requirement).map((line) => (
                        <View key={line.key} style={styles.line}>
                            <Text
                                variant="footnote"
                                script="mono"
                                weight="medium"
                                tone="muted"
                                style={styles.day}
                            >
                                {line.day}
                            </Text>
                            <Text variant="subhead" tone="ink2" style={styles.what}>
                                {line.text}
                            </Text>
                        </View>
                    ))}
                </View>
                <TextField
                    label="Result or note (optional)"
                    value={note}
                    onChangeText={setNote}
                    maxLength={MAX_REQUIREMENT_NOTE}
                    editable={!writes.pending}
                    testID="requirement-note"
                />
                {writes.error ? (
                    <Callout tone="warning" title={describeError(writes.error).title}>
                        {describeError(writes.error).body ?? ''}
                    </Callout>
                ) : null}
            </Sheet>
            <ConfirmSheet
                visible={removing}
                title={t('Remove {name}?', { name })}
                body={
                    requirement.status === 'pending'
                        ? t(
                              '{patient} has not been told about it yet. It comes off the list and stops warning. The record keeps who removed it and when.',
                              { patient: patientName },
                          )
                        : t(
                              '{patient} was already told about it. It comes off the list and stops warning. The record keeps who removed it and when.',
                              { patient: patientName },
                          )
                }
                confirmLabel="Remove"
                cancelLabel="Keep it"
                destructive
                writes="edit"
                loading={writes.pending}
                onConfirm={() => write(() => api.removeRequirement(id))}
                onCancel={() => setRemoving(false)}
                testID="requirement-remove-confirm"
            />
        </>
    );
}

const styles = StyleSheet.create({
    history: {
        gap: space[2],
        paddingVertical: space[3],
        paddingHorizontal: space[3.5],
        borderRadius: radius.lg,
        backgroundColor: color.canvas,
    },
    line: { flexDirection: 'row', alignItems: 'baseline', gap: space[2.5] },
    day: { width: 64 },
    what: { flex: 1 },
});
