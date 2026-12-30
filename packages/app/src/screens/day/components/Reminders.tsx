import { FontAwesome } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {
    Button,
    EmptyState,
    FolderTabs,
    noteBlockedWrite,
    type PullToRefresh,
    SkeletonRows,
    Switch,
    usePanes,
    usePendingAction,
    writesPausedNow,
} from '../../../components/ui';
import { playCue } from '../../../feedback';
import { useLocale, useT } from '../../../i18n';
import { forgetAlarmDismissal, useRearmReminderNudges, useRemindersOffToday } from '../../../notifications';
import { border, color, size, space, Text } from '../../../theme';
import { openWhatsApp } from '../../../whatsapp';
import { FollowUpList, type Said, UndoToast } from '../../requirements/components/FollowUpList';
import type { FollowUpQuery } from '../../requirements/useFollowUp';
import { api, type PendingReminder, type QueryResult } from '../data';
import { describeError } from '../errors';
import { dateKey, relativeDayLabel, time12, todayKey } from '../time';
import { BellIcon, CheckIcon, CloseIcon, LabIcon, RequirementIcon, RescheduleIcon, RetryIcon } from './icons';

export type ReminderTab = 'visits' | 'requirements';

export type RemindersProps = {
    query: QueryResult<PendingReminder[]>;
    followUp: FollowUpQuery;
    /** The doctor follows up requirements first, the desk the visits. */
    start: ReminderTab;
    pull?: PullToRefresh;
    onOpenRecord?: (patientId: string) => void;
};

const NARROW_LIST = 390;

/** Whether the pane beside the card leaves too little width for a button next to a name. */
function useNarrowList(): boolean {
    const { wide, list } = usePanes();
    return wide && list < NARROW_LIST;
}

export function Reminders({ query, followUp, start, pull, onOpenRecord }: RemindersProps) {
    const [tab, setTab] = useState(start);
    const [said, setSaid] = useState<Said | null>(null);
    const narrow = useNarrowList();
    const { foot } = usePanes();
    const tabIcon = (Icon: typeof RequirementIcon) => (selected: boolean) =>
        narrow ? null : <Icon size={18} stroke={selected ? color.ink : color.ink2} />;

    return (
        <View style={styles.pane}>
            <ScrollView
                contentContainerStyle={[styles.list, { paddingBottom: Math.max(size.nav, foot + space[4]) }]}
                showsVerticalScrollIndicator={false}
                refreshControl={pull?.refreshControl}
                {...pull?.scrollProps}
            >
                <FolderTabs<ReminderTab>
                    accessibilityLabel="Visits or requirements"
                    value={tab}
                    onChange={setTab}
                    tabs={[
                        {
                            value: 'visits',
                            label: 'Visits',
                            count: query.data?.length ?? 0,
                            icon: tabIcon(RescheduleIcon),
                        },
                        {
                            value: 'requirements',
                            label: 'Requirements',
                            count: followUp.toTell.length,
                            icon: tabIcon(RequirementIcon),
                            grow: 1.35,
                        },
                    ]}
                    testID="reminder-tabs"
                >
                    {tab === 'visits' ? (
                        <VisitReminders query={query} narrow={narrow} onOpenRecord={onOpenRecord} />
                    ) : (
                        <FollowUpList
                            lists={followUp}
                            narrow={narrow}
                            onOpenRecord={onOpenRecord}
                            onSaid={setSaid}
                        />
                    )}
                </FolderTabs>
            </ScrollView>
            <UndoToast said={said} onDismiss={() => setSaid(null)} onUndone={followUp.query.refetch} />
        </View>
    );
}

function VisitReminders({
    query,
    narrow,
    onOpenRecord,
}: {
    query: QueryResult<PendingReminder[]>;
    narrow: boolean;
    onOpenRecord?: (patientId: string) => void;
}) {
    const [settled, setSettled] = useState<ReadonlySet<string>>(new Set());
    const [failed, setFailed] = useState<{ name: string; what: 'reminder' | 'lab' } | null>(null);
    const [labBack, setLabBack] = useState<ReadonlySet<string>>(new Set());
    const t = useT();

    const rearm = useRearmReminderNudges();

    const pending = (query.data ?? []).filter((row) => !settled.has(row.id));

    const landed = [...labBack].filter(
        (id) => query.data?.find((row) => row.id === id)?.labStatus !== 'pending',
    );
    if (landed.length > 0) {
        setLabBack((current) => new Set([...current].filter((id) => !landed.includes(id))));
    }

    function forget(id: string) {
        setSettled((current) => {
            const next = new Set(current);
            next.delete(id);
            return next;
        });
    }

    async function settle(reminder: PendingReminder, how: 'sent' | 'skipped') {
        if (writesPausedNow()) {
            noteBlockedWrite('edit');
            return;
        }
        setSettled((current) => new Set(current).add(reminder.id));
        setFailed(null);

        try {
            if (how === 'sent') {
                await api.markReminderSent(reminder.id);
            } else {
                await api.markReminderSkipped(reminder.id);
            }
            rearm();
        } catch {
            playCue('problem');
            forget(reminder.id);
            setFailed({ name: reminder.patient.name, what: 'reminder' });
        }
    }

    async function markLabBack(reminder: PendingReminder) {
        if (writesPausedNow()) {
            noteBlockedWrite('edit');
            return;
        }
        setLabBack((current) => new Set(current).add(reminder.id));
        setFailed(null);

        try {
            await api.markLabReady(reminder.appointmentId);
            playCue('done');
        } catch {
            playCue('problem');
            setLabBack((current) => {
                const next = new Set(current);
                next.delete(reminder.id);
                return next;
            });
            setFailed({ name: reminder.patient.name, what: 'lab' });
        }
    }

    async function open(reminder: PendingReminder) {
        // A reminder sent while view-only could never be marked sent, so it would come back.
        if (writesPausedNow()) {
            noteBlockedWrite('edit');
            return;
        }
        await openWhatsApp(reminder.whatsAppUrl, reminder.whatsappApp).then(
            () => settle(reminder, 'sent'),
            () => setFailed({ name: reminder.patient.name, what: 'reminder' }),
        );
    }

    if (query.status === 'loading') return <SkeletonRows count={3} />;

    if (query.status === 'error' && query.error && pending.length === 0) {
        const described = describeError(query.error);
        return (
            <EmptyState
                icon={<RetryIcon size={22} stroke={color.ink2} />}
                title={described.title}
                body={described.body}
                actionLabel="Try again"
                onAction={query.refetch}
            />
        );
    }

    if (pending.length === 0) {
        return (
            <EmptyState
                icon={<CheckIcon size={22} stroke={color.ink2} />}
                title="Everyone has been messaged"
                body="No reminder is waiting to go out."
            />
        );
    }

    return (
        <>
            <AlarmToday />
            {failed ? (
                <Text variant="subhead" tone="due" style={styles.failed} accessibilityLiveRegion="polite">
                    {failed.what === 'lab'
                        ? t("{name}'s lab work could not be marked — try again.", { name: failed.name })
                        : t("{name}'s reminder could not be marked — try again.", { name: failed.name })}
                </Text>
            ) : null}
            <View style={styles.rows}>
                {pending.map((reminder) => (
                    <ReminderRow
                        key={reminder.id}
                        reminder={reminder}
                        narrow={narrow}
                        labPending={reminder.labStatus === 'pending' && !labBack.has(reminder.id)}
                        onLabBack={() => void markLabBack(reminder)}
                        onSend={() => void open(reminder)}
                        onSkip={() => void settle(reminder, 'skipped')}
                        onOpenRecord={onOpenRecord && (() => onOpenRecord(reminder.patient.id))}
                    />
                ))}
            </View>
        </>
    );
}

function AlarmToday() {
    const t = useT();
    const off = useRemindersOffToday();
    const rearm = useRearmReminderNudges();
    const [shown, setShown] = useState<boolean | null>(null);
    const [failed, setFailed] = useState(false);

    if (shown !== null && shown === off) setShown(null);

    const toggle = usePendingAction(async () => {
        setFailed(false);
        const today = todayKey();
        try {
            if (off) {
                forgetAlarmDismissal();
                await api.resumeRemindersToday(today);
            } else {
                await api.dismissRemindersToday(today);
            }
            setShown(!off);
        } catch {
            setFailed(true);
        } finally {
            rearm();
        }
    });

    const quiet = shown ?? off;
    let line = 'Alarm repeats until these are sent';
    if (quiet) line = 'The reminder alarm is off for today.';
    if (failed) line = 'The reminder alarm could not be changed — try again.';
    return (
        <View style={styles.alarm}>
            <BellIcon size={16} stroke={failed ? color.due : color.ink2} />
            <Text variant="subhead" weight="medium" tone={failed ? 'due' : 'ink2'} style={styles.alarmText}>
                {t(line)}
            </Text>
            <Switch
                value={!quiet}
                onValueChange={toggle.run}
                disabled={toggle.pending}
                accessibilityLabel="Reminder alarm today"
                testID="reminder-alarm-today"
            />
        </View>
    );
}

function ReminderRow({
    reminder,
    narrow,
    labPending,
    onLabBack,
    onSend,
    onSkip,
    onOpenRecord,
}: {
    reminder: PendingReminder;
    narrow: boolean;
    labPending: boolean;
    onLabBack: () => void;
    onSend: () => void;
    onSkip: () => void;
    onOpenRecord?: (() => void) | undefined;
}) {
    const t = useT();
    const { time, meridiem } = time12(reminder.startsAt, useLocale());
    const day = relativeDayLabel(dateKey(reminder.startsAt));
    const when = `${day} · ${time} ${meridiem}`;

    const who = (
        <>
            <Text variant="headline" weight="semibold" numberOfLines={1}>
                {reminder.patient.name}
            </Text>
            <Text variant="subhead" tone="muted" numberOfLines={1}>
                {when}
            </Text>
            {labPending ? (
                <View style={styles.lab}>
                    <LabIcon size={13} stroke={color.due} />
                    <Text variant="subhead" weight="semibold" tone="due" numberOfLines={1}>
                        {t('Lab not back yet')}
                    </Text>
                </View>
            ) : null}
        </>
    );

    const whatsapp = <FontAwesome name="whatsapp" size={15} color={labPending ? color.ink : color.inverse} />;

    return (
        <View style={styles.item}>
            <View style={styles.row}>
                {onOpenRecord ? (
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={[
                            reminder.patient.name,
                            when,
                            ...(labPending ? [t('Lab not back yet')] : []),
                        ].join(', ')}
                        accessibilityHint={t("Opens the patient's record")}
                        accessibilityActions={[
                            ...(labPending
                                ? [{ name: 'labBack', label: t('Mark the lab work as back') }]
                                : []),
                            { name: 'send', label: t('Send the reminder on WhatsApp') },
                            { name: 'skip', label: t('Skip this reminder') },
                        ]}
                        onAccessibilityAction={(event) => {
                            const action = event.nativeEvent.actionName;
                            if (action === 'labBack') onLabBack();
                            else if (action === 'send') onSend();
                            else onSkip();
                        }}
                        onPress={onOpenRecord}
                        hitSlop={space[1]}
                        style={({ pressed }) => [styles.body, pressed && styles.pressed]}
                    >
                        {who}
                    </Pressable>
                ) : (
                    <View style={styles.body}>{who}</View>
                )}

                <View style={styles.controls}>
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t("Skip {name}'s reminder", { name: reminder.patient.name })}
                        onPress={onSkip}
                        hitSlop={space[2]}
                        style={({ pressed }) => [styles.skip, pressed && styles.pressed]}
                    >
                        <CloseIcon size={16} />
                    </Pressable>

                    {labPending || narrow ? null : (
                        <Button
                            label="WhatsApp"
                            writes="edit"
                            variant="whatsapp"
                            size="md"
                            icon={whatsapp}
                            style={styles.send}
                            onPress={onSend}
                        />
                    )}
                </View>
            </View>
            {narrow && !labPending ? (
                <Button
                    label="WhatsApp"
                    writes="edit"
                    variant="whatsapp"
                    size="md"
                    icon={whatsapp}
                    style={styles.send}
                    onPress={onSend}
                />
            ) : null}
            {labPending ? (
                <View style={styles.labActions}>
                    <Button
                        label="Send anyway"
                        writes="edit"
                        variant="secondary"
                        size="md"
                        icon={whatsapp}
                        style={styles.labAction}
                        onPress={onSend}
                    />
                    <Button
                        label="Lab's back"
                        writes="edit"
                        size="md"
                        icon={<LabIcon size={15} stroke={color.inverse} />}
                        style={styles.labAction}
                        onPress={onLabBack}
                    />
                </View>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    pane: { flex: 1 },
    list: { paddingHorizontal: size.bleed },
    rows: { marginBottom: -border.hair },
    alarm: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[2],
        minHeight: size.control,
        borderBottomWidth: border.hair,
        borderBottomColor: color.line,
    },
    alarmText: { flex: 1 },
    failed: { paddingTop: space[3] },
    item: {
        justifyContent: 'center',
        gap: space[3],
        paddingVertical: space[3],
        minHeight: size.row,
        borderBottomWidth: border.hair,
        borderBottomColor: color.line,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
    lab: { flexDirection: 'row', alignItems: 'center', gap: space[1.5] },
    labActions: { flexDirection: 'row', gap: space[2] },
    labAction: { flex: 1 },
    body: { flex: 1, gap: space[0.5] },
    controls: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
    skip: { padding: space[1] },
    pressed: { opacity: 0.5 },
    send: { paddingHorizontal: space[3.5] },
});
