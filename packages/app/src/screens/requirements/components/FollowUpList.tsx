import { FontAwesome } from '@expo/vector-icons';
import { type ReactNode, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button, Callout, Chevron, EmptyState, Toast } from '../../../components/ui';
import { StatusToast, ToastMark, useToast } from '../../../feedback';
import { useT } from '../../../i18n';
import { border, color, size, space, Text } from '../../../theme';
import { CheckIcon, RequirementIcon, RetryIcon } from '../../day/components/icons';
import { api, type FollowUp } from '../../day/data';
import { describeError } from '../../day/errors';
import { forWhat, isToday, waitingLine } from '../copy';
import type { FollowUpQuery } from '../useFollowUp';
import { useRequirementWrites } from '../useRequirementWrites';
import { RequirementsSheet } from './RequirementsSheet';
import { TellSheet } from './TellSheet';

export type FollowUpListProps = {
    lists: FollowUpQuery;
    /** In a pane too narrow for a button beside the name. */
    narrow: boolean;
    onOpenRecord?: (patientId: string) => void;
    /** Shows what was just done, with a way back. */
    onSaid: (said: Said) => void;
};

export interface Said {
    message: string;
    undo: () => Promise<void>;
}

/** Who still has to be told, then who was told and has not come back. */
export function FollowUpList({ lists, narrow, onOpenRecord, onSaid }: FollowUpListProps) {
    const t = useT();
    const [showWaiting, setShowWaiting] = useState(false);
    const [telling, setTelling] = useState({ group: null as FollowUp | null, open: false, seq: 0 });
    const [ticking, setTicking] = useState({ group: null as FollowUp | null, open: false });
    const writes = useRequirementWrites();
    const { query, toTell, waiting, waitingPatients } = lists;

    function tell(group: FollowUp) {
        setTelling((before) => ({ group, open: true, seq: before.seq + 1 }));
    }

    function told(group: FollowUp, ids: string[]) {
        setTelling((before) => ({ ...before, open: false }));
        query.refetch();
        onSaid({
            message: t('{name} marked as requested', { name: group.patient.name }),
            undo: () => api.undoRequirementsTold(ids),
        });
    }

    function markDone(group: FollowUp) {
        const [only, ...others] = group.items;
        if (!only) return;
        // One tap cannot say which of several came back, so they are ticked one by one.
        if (others.length > 0) {
            setTicking({ group, open: true });
            return;
        }
        writes.mutate(() => api.markRequirementsDone([only.id]), {
            onSuccess: () => {
                query.refetch();
                onSaid({
                    message: t('{name} marked done', { name: only.name }),
                    undo: () => api.undoRequirementsDone([only.id]),
                });
            },
        });
    }

    if (query.error && !query.data) {
        const failure = describeError(query.error);
        return (
            <EmptyState
                icon={<RetryIcon size={22} stroke={color.ink2} />}
                title={failure.title}
                body={failure.body}
                actionLabel="Try again"
                onAction={query.refetch}
            />
        );
    }
    if (query.data && toTell.length === 0 && waiting.length === 0) {
        return (
            <EmptyState
                icon={<CheckIcon size={22} stroke={color.ink2} />}
                title="Nothing to follow up"
                body="What a procedure needs first shows here until it is done."
            />
        );
    }

    const waitingLabel =
        waitingPatients === 1
            ? t('Waiting on 1 patient')
            : t('Waiting on {count} patients', { count: waitingPatients });
    return (
        <View>
            {writes.error ? (
                <Callout tone="warning" title={describeError(writes.error).title}>
                    {describeError(writes.error).body ?? ''}
                </Callout>
            ) : null}
            {toTell.map((group) => (
                <GroupRow
                    key={group.key}
                    group={group}
                    narrow={narrow}
                    onOpenRecord={onOpenRecord}
                    action={
                        <Button
                            label="WhatsApp"
                            writes="edit"
                            variant="whatsapp"
                            size="md"
                            icon={<FontAwesome name="whatsapp" size={16} color={color.inverse} />}
                            onPress={() => tell(group)}
                            style={styles.action}
                            testID={`tell-${group.key}`}
                        />
                    }
                />
            ))}
            {waiting.length > 0 ? (
                <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: showWaiting }}
                    onPress={() => setShowWaiting(!showWaiting)}
                    style={({ pressed }) => [styles.waiting, pressed && styles.pressed]}
                    testID="requirements-waiting"
                >
                    <RequirementIcon size={15} />
                    <Text variant="subhead" weight="semibold" tone="ink2" style={styles.grow}>
                        {waitingLabel}
                    </Text>
                    <Chevron direction={showWaiting ? 'up' : 'down'} />
                </Pressable>
            ) : null}
            {showWaiting ? (
                <View style={styles.waitingRows}>
                    {waiting.map((group) => (
                        <GroupRow
                            key={group.key}
                            group={group}
                            narrow={narrow}
                            urgent={isToday(group)}
                            onOpenRecord={onOpenRecord}
                            action={
                                <Button
                                    label="Mark done"
                                    writes="edit"
                                    variant="secondary"
                                    size="md"
                                    icon={<CheckIcon size={14} stroke={color.ink} />}
                                    disabled={writes.pending}
                                    onPress={() => markDone(group)}
                                    style={styles.action}
                                    testID={`done-${group.key}`}
                                />
                            }
                        />
                    ))}
                </View>
            ) : null}

            {telling.group ? (
                <TellSheet
                    key={`tell:${telling.seq}`}
                    visible={telling.open}
                    group={telling.group}
                    onClose={() => setTelling((before) => ({ ...before, open: false }))}
                    onTold={(ids) => telling.group && told(telling.group, ids)}
                />
            ) : null}
            {ticking.group ? (
                <RequirementsSheet
                    visible={ticking.open}
                    patient={ticking.group.patient}
                    onClose={() => setTicking((before) => ({ ...before, open: false }))}
                    onChanged={query.refetch}
                />
            ) : null}
        </View>
    );
}

function GroupRow({
    group,
    narrow,
    urgent = false,
    action,
    onOpenRecord,
}: {
    group: FollowUp;
    narrow: boolean;
    urgent?: boolean;
    action: ReactNode;
    onOpenRecord?: (patientId: string) => void;
}) {
    const t = useT();
    const { patient } = group;
    return (
        <View style={styles.row}>
            <View style={styles.head}>
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${patient.name}, ${forWhat(group)}`}
                    accessibilityHint={t("Opens the patient's record")}
                    disabled={!onOpenRecord}
                    onPress={() => onOpenRecord?.(patient.id)}
                    style={({ pressed }) => [styles.who, pressed && styles.pressed]}
                >
                    <Text variant="headline" weight="semibold" numberOfLines={1}>
                        {patient.name}
                    </Text>
                    <Text
                        variant="subhead"
                        weight={urgent ? 'semibold' : 'regular'}
                        tone={urgent ? 'due' : 'muted'}
                        numberOfLines={2}
                    >
                        {forWhat(group)}
                    </Text>
                </Pressable>
                {narrow ? null : <View>{action}</View>}
            </View>
            {narrow ? action : null}
            <View style={styles.items}>
                {group.items.map((item) => (
                    <View key={item.id} style={styles.item}>
                        <RequirementIcon size={13} stroke={color.due} />
                        <Text
                            variant="subhead"
                            weight="semibold"
                            tone="ink2"
                            numberOfLines={1}
                            style={styles.grow}
                        >
                            {item.name}
                        </Text>
                        <Text variant="footnote" tone="muted">
                            {waitingLine(item)}
                        </Text>
                    </View>
                ))}
            </View>
        </View>
    );
}

export function UndoToast({
    said,
    onDismiss,
    onUndone,
}: {
    said: Said | null;
    onDismiss: () => void;
    onUndone: () => void;
}) {
    const { toast, showToast, hideToast } = useToast();

    async function undo() {
        try {
            await said?.undo();
            onUndone();
        } catch {
            showToast('That could not be undone. Try again.', 'problem');
        }
    }

    return (
        <>
            <Toast
                visible={said !== null}
                message={said?.message ?? ''}
                mark={<ToastMark key={said?.message} tone="done" />}
                actionLabel="Undo"
                onAction={() => void undo()}
                onDismiss={onDismiss}
                testID="requirement-toast"
            />
            <StatusToast toast={toast} onDismiss={hideToast} />
        </>
    );
}

const styles = StyleSheet.create({
    row: {
        gap: space[2],
        paddingVertical: space[3],
        borderBottomWidth: border.hair,
        borderBottomColor: color.line,
    },
    head: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
    who: { flex: 1, minWidth: 0, gap: space[0.5] },
    items: { gap: space[1] },
    item: { flexDirection: 'row', alignItems: 'center', gap: space[1.5] },
    action: { paddingHorizontal: space[3.5] },
    waiting: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: size.control },
    waitingRows: {
        marginBottom: -border.hair,
        borderTopWidth: border.hair,
        borderTopColor: color.line,
    },
    grow: { flex: 1 },
    pressed: { opacity: 0.6 },
});
