import { FontAwesome } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
    Button,
    Callout,
    Card,
    CardDivider,
    Chevron,
    noteBlockedWrite,
    Sheet,
    SkeletonRows,
    writesPausedNow,
} from '../../../components/ui';
import { useT } from '../../../i18n';
import { color, radius, size, space, Text, type TextTone } from '../../../theme';
import { CheckIcon, PlusIcon } from '../../day/components/icons';
import { api, type FollowUp, type PatientRequirement, useLocalQuery } from '../../day/data';
import { describeError } from '../../day/errors';
import { openOf, recordGroups, STATE_NAME, stateDetail } from '../copy';
import { useRequirementWrites } from '../useRequirementWrites';
import { AddRequirementsSheet } from './AddRequirementsSheet';
import { RequirementSheet } from './RequirementSheet';
import { TellSheet } from './TellSheet';

export type RequirementsSheetProps = {
    visible: boolean;
    patient: { id: string; name: string };
    onClose: () => void;
    onChanged?: () => void;
};

type Shown =
    | { sheet: 'add'; seq: number }
    | { sheet: 'one'; seq: number; row: PatientRequirement }
    | { sheet: 'tell'; seq: number; group: FollowUp };

/** Everything one patient has to do, in all three states, and the sheets that change it. */
export function RequirementsSheet({ visible, patient, onClose, onChanged }: RequirementsSheetProps) {
    const t = useT();
    const list = useLocalQuery(`requirements:${patient.id}`, () => api.requirementsOf(patient.id), {
        enabled: visible,
    });
    const followUp = useLocalQuery('requirements-follow-up', api.requirementsToFollowUp, {
        enabled: visible,
    });
    const writes = useRequirementWrites();
    const [shown, setShown] = useState<Shown | null>(null);
    const [open, setOpen] = useState(false);

    const rows = list.data ?? [];
    const pending = openOf(rows).filter((row) => row.current && row.status === 'pending');
    const toTell = pendingGroup(followUp.data, patient.id);
    const [only] = pending;
    const current = rows.filter((row) => row.current).map((row) => row.requirementId);

    function changed() {
        list.refetch();
        followUp.refetch();
        onChanged?.();
    }

    function show(
        next:
            | { sheet: 'add' }
            | { sheet: 'one'; row: PatientRequirement }
            | { sheet: 'tell'; group: FollowUp },
    ) {
        setShown((before) => ({ ...next, seq: (before?.seq ?? 0) + 1 }));
        setOpen(true);
    }

    function toggle(row: PatientRequirement) {
        if (writesPausedNow()) {
            noteBlockedWrite('edit');
            return;
        }
        const job =
            row.status === 'done'
                ? () => api.undoRequirementsDone([row.id])
                : () => api.markRequirementsDone([row.id]);
        writes.mutate(job, { onSuccess: changed });
    }

    const closeInner = () => setOpen(false);

    return (
        <>
            <Sheet
                visible={visible}
                onClose={onClose}
                title="Requirements"
                subtitle={patient.name}
                testID="requirements-sheet"
                footer={
                    <View style={styles.actions}>
                        <Button
                            label="Add"
                            writes="edit"
                            variant="ghost"
                            icon={<PlusIcon size={16} stroke={color.ink} />}
                            onPress={() => show({ sheet: 'add' })}
                            style={styles.add}
                            testID="requirements-add"
                        />
                        {toTell && only ? (
                            <Button
                                label={
                                    pending.length === 1
                                        ? t('Tell about {name}', { name: only.name })
                                        : t('Tell the patient')
                                }
                                writes="edit"
                                variant="whatsapp"
                                icon={<FontAwesome name="whatsapp" size={19} color={color.inverse} />}
                                onPress={() => show({ sheet: 'tell', group: toTell })}
                                style={styles.tell}
                                testID="requirements-tell"
                            />
                        ) : null}
                    </View>
                }
            >
                {list.status === 'loading' ? <SkeletonRows count={3} /> : null}
                {list.error && !list.data ? (
                    <Callout tone="warning" title={describeError(list.error).title}>
                        {describeError(list.error).body ?? ''}
                    </Callout>
                ) : null}
                {list.data && rows.length === 0 ? (
                    <Text variant="subhead" tone="muted">
                        {t('Nothing is needed from this patient. Add a test, an X-ray or a form here.')}
                    </Text>
                ) : null}
                {recordGroups(rows).map((group) => (
                    <Card key={group.key}>
                        <View style={styles.groupHead}>
                            <Text
                                variant="callout"
                                weight="bold"
                                accessibilityRole="header"
                                style={styles.grow}
                            >
                                {group.title}
                            </Text>
                            {group.day ? (
                                <Text variant="subhead" tone="ink2">
                                    {group.day}
                                </Text>
                            ) : null}
                        </View>
                        {group.rows.map((row) => (
                            <View key={row.id}>
                                <CardDivider />
                                <ListRow
                                    row={row}
                                    writing={writes.pending}
                                    onToggle={() => toggle(row)}
                                    onOpen={() => show({ sheet: 'one', row })}
                                />
                            </View>
                        ))}
                    </Card>
                ))}
                {writes.error ? (
                    <Callout tone="warning" title={describeError(writes.error).title}>
                        {describeError(writes.error).body ?? ''}
                    </Callout>
                ) : null}
            </Sheet>

            {shown?.sheet === 'add' ? (
                <AddRequirementsSheet
                    key={`add:${shown.seq}`}
                    visible={open}
                    patient={patient}
                    hidden={current}
                    onClose={closeInner}
                    onChanged={changed}
                />
            ) : null}
            {shown?.sheet === 'one' ? (
                <RequirementSheet
                    key={`one:${shown.seq}`}
                    visible={open}
                    requirement={shown.row}
                    patientName={patient.name}
                    onClose={closeInner}
                    onChanged={changed}
                />
            ) : null}
            {shown?.sheet === 'tell' ? (
                <TellSheet
                    key={`tell:${shown.seq}`}
                    visible={open}
                    group={shown.group}
                    onClose={closeInner}
                    onTold={() => {
                        closeInner();
                        changed();
                    }}
                />
            ) : null}
        </>
    );
}

/** One message covers everything still to say, dated by the visit that comes first. */
function pendingGroup(groups: readonly FollowUp[] | undefined, patientId: string): FollowUp | null {
    const own = (groups ?? []).filter(
        (group) => group.patient.id === patientId && group.items.some((item) => item.status === 'pending'),
    );
    const [first] = own;
    if (!first) return null;
    const items = own.flatMap((group) => group.items);
    const procedures = [...new Set(own.flatMap((group) => group.procedures))];
    return { ...first, items, procedures };
}

const STATE_TONE: Record<PatientRequirement['status'], TextTone> = {
    pending: 'dueText',
    requested: 'accentText',
    done: 'successText',
};

function ListRow({
    row,
    writing,
    onToggle,
    onOpen,
}: {
    row: PatientRequirement;
    writing: boolean;
    onToggle: () => void;
    onOpen: () => void;
}) {
    const t = useT();
    const done = row.status === 'done';
    const ring = row.status === 'pending' ? styles.ringPending : styles.ringRequested;
    return (
        <View style={styles.row}>
            <Pressable
                accessibilityRole="checkbox"
                accessibilityLabel={t('{name} done', { name: row.name })}
                accessibilityState={{ checked: done, disabled: writing }}
                disabled={writing}
                onPress={onToggle}
                style={({ pressed }) => [styles.tick, pressed && styles.pressed]}
                testID={`requirement-tick-${row.id}`}
            >
                <View style={[styles.ring, done ? styles.ringDone : ring]}>
                    {done ? <CheckIcon size={14} stroke={color.inverse} width={3} /> : null}
                </View>
            </Pressable>
            <Pressable
                accessibilityRole="button"
                onPress={onOpen}
                style={({ pressed }) => [styles.rowBody, pressed && styles.pressed]}
                testID={`requirement-open-${row.id}`}
            >
                <View style={styles.rowText}>
                    <Text variant="body" weight="semibold" tone={done ? 'ink2' : 'ink'}>
                        {row.name}
                    </Text>
                    <View style={styles.state}>
                        <Text variant="footnote" weight="semibold" tone={STATE_TONE[row.status]}>
                            {t(STATE_NAME[row.status])}
                        </Text>
                        <Text variant="footnote" tone="ink2" numberOfLines={1} style={styles.shrink}>
                            {`· ${stateDetail(row)}`}
                        </Text>
                    </View>
                    {row.note ? (
                        <Text variant="footnote" tone="ink2">
                            {row.note}
                        </Text>
                    ) : null}
                </View>
                <Chevron />
            </Pressable>
        </View>
    );
}

const RING = 24;

const styles = StyleSheet.create({
    actions: { flexDirection: 'row', gap: space[2] },
    add: { flex: 1 },
    tell: { flex: 1.4, paddingHorizontal: space[3] },
    grow: { flex: 1 },
    shrink: { flexShrink: 1 },
    groupHead: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        minHeight: size.row,
        paddingHorizontal: space[3.5],
        backgroundColor: color.canvas,
    },
    row: { flexDirection: 'row', alignItems: 'center', minHeight: 62 },
    tick: { width: 50, minHeight: size.row, alignItems: 'center', justifyContent: 'center' },
    ring: {
        width: RING,
        height: RING,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radius.full,
        borderWidth: space[0.5],
    },
    ringPending: { borderColor: color.due },
    ringRequested: { borderColor: color.muted },
    ringDone: { borderColor: color.success, backgroundColor: color.success },
    rowBody: {
        flex: 1,
        flexDirection: 'row',
        alignSelf: 'stretch',
        alignItems: 'center',
        gap: space[3],
        paddingVertical: space[2.5],
        paddingEnd: space[3.5],
    },
    rowText: { flex: 1, minWidth: 0, gap: space[0.5] },
    state: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
    pressed: { opacity: 0.6 },
});
