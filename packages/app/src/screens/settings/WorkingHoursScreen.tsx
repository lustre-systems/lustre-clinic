import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { type RouterOutput, useTRPC } from '../../api';
import { formatSpan } from '../../components/domain';
import {
    Button,
    Callout,
    Card,
    CardDivider,
    Chevron,
    Select,
    Sheet,
    Switch,
    Tag,
    Toast,
    usePanes,
    usePendingAction,
    usePullToRefresh,
} from '../../components/ui';
import { useLocale, useT } from '../../i18n';
import { UNSAVED_COPY, useUnsaved, useUnsavedGuard } from '../../shell/unsaved';
import { color, size, space, Text } from '../../theme';
import { keyParts, todayKey } from '../day/time';
import { Pane } from './components/Pane';
import { ErrorState, SkeletonRows } from './components/QueryStates';
import { TimePickerField } from './components/TimePickerField';
import { errorText } from './data/errors';
import { minutesFromTime, timeFromMinutes } from './data/reminders';

type Branch = RouterOutput['branch']['list'][number];
type ClinicDay = RouterOutput['settings']['schedule'][number];

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

function daySpan(day: ClinicDay, locale: 'en' | 'ar'): string {
    return formatSpan(minutesFromTime(day.opensAt), minutesFromTime(day.closesAt), locale);
}

export function WorkingHoursScreen({ onBack }: { onBack: () => void }) {
    const trpc = useTRPC();
    const t = useT();

    const schedule = useQuery(trpc.settings.schedule.queryOptions());
    const branches = useQuery(trpc.branch.list.queryOptions({ includeInactive: true }));
    const { wide } = usePanes();
    // A save can finish after a fold, so it asks for the layout of that moment.
    const wideNow = useRef(wide);
    wideNow.current = wide;
    const unsaved = useUnsavedGuard();
    const [picked, setEditing] = useState<number | null>(null);
    // Beside the week the editor is always open, so it starts on today.
    const [today] = useState(() => keyParts(todayKey()).weekday);
    const editing = picked ?? (wide ? today : null);
    const [wasWide, setWasWide] = useState(wide);
    if (wasWide !== wide) {
        setWasWide(wide);
        if (picked === null && unsaved()) setEditing(today);
    }
    const [toast, setToast] = useState<string | null>(null);

    const loading = schedule.isLoading || branches.isLoading;
    const error = schedule.error ?? branches.error;
    const byWeekday = new Map((schedule.data ?? []).map((day) => [day.weekday, day]));
    const branchName = (id: string) => branches.data?.find((b) => b.id === id)?.name ?? t('Unknown branch');

    function reload() {
        void schedule.refetch();
        void branches.refetch();
    }

    const pull = usePullToRefresh(reload, schedule.isFetching || branches.isFetching);

    return (
        <Pane
            title="Working hours"
            onBack={onBack}
            pull={pull}
            overlay={
                <Toast visible={toast !== null} message={toast ?? ''} onDismiss={() => setToast(null)} />
            }
        >
            {loading ? <SkeletonRows count={7} trailing /> : null}

            {error ? (
                <ErrorState
                    message={errorText(error)}
                    onRetry={reload}
                    retrying={schedule.isFetching || branches.isFetching}
                />
            ) : null}

            {schedule.data && branches.data ? (
                <View style={wide ? styles.beside : styles.stack}>
                    <View style={[styles.stack, wide && styles.half]}>
                        <Card>
                            {WEEKDAYS.map((name, weekday) => (
                                <View key={name}>
                                    {weekday > 0 ? <CardDivider /> : null}
                                    <DayRow
                                        name={t(name)}
                                        day={byWeekday.get(weekday)}
                                        branchName={branchName}
                                        selected={wide && weekday === editing}
                                        onPress={() => {
                                            if (weekday === editing) return;
                                            if (unsaved()) setToast(UNSAVED_COPY);
                                            else setEditing(weekday);
                                        }}
                                    />
                                </View>
                            ))}
                        </Card>

                        <Text variant="footnote" tone="muted" style={styles.note}>
                            {t(
                                'These are the hours the day view draws and the booking screen defaults to. Booking outside them is still allowed.',
                            )}
                        </Text>
                    </View>

                    {editing !== null ? (
                        <DayEditor
                            key={editing}
                            weekday={editing}
                            name={t(WEEKDAYS[editing] ?? '')}
                            day={byWeekday.get(editing)}
                            branches={branches.data}
                            inline={wide}
                            onClose={() => setEditing(null)}
                            onSaved={(message) => {
                                setEditing(wideNow.current ? editing : null);
                                setToast(message);
                            }}
                        />
                    ) : null}
                </View>
            ) : null}
        </Pane>
    );
}

type DayRowProps = {
    name: string;
    day: ClinicDay | undefined;
    branchName: (id: string) => string;
    selected: boolean;
    onPress: () => void;
};

function DayRow({ name, day, branchName, selected, onPress }: DayRowProps) {
    const locale = useLocale();
    const t = useT();
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={day ? `${name}, ${daySpan(day, locale)}` : `${name}, ${t('closed')}`}
            accessibilityState={{ selected }}
            onPress={onPress}
            style={({ pressed }) => [styles.row, (pressed || selected) && styles.pressed]}
        >
            <View style={styles.rowText}>
                <Text variant="body" weight="medium">
                    {name}
                </Text>
                {day ? (
                    <Text variant="subhead" tone="muted" numberOfLines={1}>
                        {branchName(day.branchId)}
                    </Text>
                ) : null}
            </View>

            {day ? (
                <Text variant="subhead" tone="ink2" script="mono" numberOfLines={1}>
                    {daySpan(day, locale)}
                </Text>
            ) : (
                <Tag tone="muted" variant="muted">
                    CLOSED
                </Tag>
            )}
            <Chevron direction="forward" tone="muted" />
        </Pressable>
    );
}

type Hours = { open: boolean; branchId: string | null; opens: number; closes: number };

function hoursOf(day: ClinicDay | undefined, branches: Branch[]): Hours {
    return {
        open: day !== undefined,
        branchId: day?.branchId ?? branches.find((b) => b.active)?.id ?? null,
        opens: minutesFromTime(day?.opensAt ?? '10:00'),
        closes: minutesFromTime(day?.closesAt ?? '18:00'),
    };
}

function sameHours(a: Hours, b: Hours): boolean {
    if (!a.open && !b.open) return true;
    return a.open === b.open && a.branchId === b.branchId && a.opens === b.opens && a.closes === b.closes;
}

type DayEditorProps = {
    weekday: number;
    name: string;
    day: ClinicDay | undefined;
    branches: Branch[];
    /** In a card beside the week, instead of a sheet over it. */
    inline: boolean;
    onClose: () => void;
    onSaved: (message: string) => void;
};

function DayEditor({ weekday, name, day, branches, inline, onClose, onSaved }: DayEditorProps) {
    const t = useT();
    const stored = hoursOf(day, branches);
    const [draft, setDraft] = useState(stored);
    const [saved, setSaved] = useState(stored);
    const [seenDay, setSeenDay] = useState(day);
    const { open, branchId, opens, closes } = draft;
    const change = (part: Partial<Hours>) => setDraft((current) => ({ ...current, ...part }));
    const dirty = !sameHours(draft, saved);

    // Another device can change this day while it is open: follow it, unless something here is unsaved.
    if (seenDay !== day) {
        setSeenDay(day);
        setSaved(stored);
        if (!dirty) setDraft(stored);
    }
    const openLabel = t('Open on {day}', { day: name });

    const options = branches
        .filter((branch) => branch.active || branch.id === day?.branchId)
        .map((branch) => ({
            value: branch.id,
            label: branch.active ? branch.name : t('{branch} (deactivated)', { branch: branch.name }),
        }));

    const trpc = useTRPC();
    const queryClient = useQueryClient();
    const onSettingsWritten = () => queryClient.invalidateQueries(trpc.settings.pathFilter());

    const setDay = useMutation(trpc.settings.setDay.mutationOptions({ onSuccess: onSettingsWritten }));
    const clearDay = useMutation(trpc.settings.clearDay.mutationOptions({ onSuccess: onSettingsWritten }));

    const orderError = open && opens >= closes ? t('Closing time must be after opening.') : undefined;
    const canSave = !open || (branchId !== null && orderError === undefined);
    const write = usePendingAction((job: () => Promise<unknown>) => job());

    const pending = write.pending;
    useUnsaved(dirty, { busy: pending });
    const failure = setDay.error ?? clearDay.error;

    // The schedule is read again before a save returns. If that already moved
    // `saved`, it is what the server holds, perhaps from another device.
    function markSaved() {
        setSaved((current) => (current === saved ? draft : current));
    }

    function onSave() {
        setDay.reset();
        clearDay.reset();
        if (!open) {
            write.run(async () => {
                await clearDay.mutateAsync({ weekday });
                markSaved();
                onSaved(t('{day} marked closed', { day: name }));
            });
            return;
        }
        if (!branchId) return;
        write.run(async () => {
            await setDay.mutateAsync({
                weekday,
                branchId,
                opensAt: timeFromMinutes(opens),
                closesAt: timeFromMinutes(closes),
            });
            markSaved();
            onSaved(t('{day} saved', { day: name }));
        });
    }

    const save = <Button label="Save" onPress={onSave} loading={pending} disabled={!canSave} block />;
    const fields = (
        <>
            {failure ? (
                <Callout tone="warning" title="Not saved">
                    {errorText(failure, {
                        NOT_FOUND: 'That branch is no longer set up. Pick another one.',
                    })}
                </Callout>
            ) : null}

            <View style={styles.switchRow}>
                <View style={styles.rowText}>
                    <Text variant={inline ? 'title3' : 'body'} weight={inline ? 'semibold' : 'medium'}>
                        {inline ? name : openLabel}
                    </Text>
                    <Text variant="subhead" tone="muted">
                        {t('Off means closed all day.')}
                    </Text>
                </View>
                <Switch
                    value={open}
                    onValueChange={(next) => change({ open: next })}
                    accessibilityLabel={openLabel}
                />
            </View>

            {open ? (
                <>
                    <Select
                        label="Branch"
                        required
                        options={options}
                        value={branchId}
                        onChange={(next) => change({ branchId: next })}
                        placeholder="Pick a branch"
                        sheetTitle="Branch"
                    />
                    <View style={inline ? styles.times : styles.stack}>
                        <View style={inline ? styles.half : undefined}>
                            <TimePickerField
                                label="Opens"
                                value={opens}
                                onChange={(next) => change({ opens: next })}
                            />
                        </View>
                        <View style={inline ? styles.half : undefined}>
                            <TimePickerField
                                label="Closes"
                                value={closes}
                                onChange={(next) => change({ closes: next })}
                                error={orderError}
                            />
                        </View>
                    </View>
                </>
            ) : null}
        </>
    );

    if (inline) {
        return (
            <Card padded style={[styles.half, styles.editor]} testID="hours-editor">
                {fields}
                {save}
            </Card>
        );
    }

    return (
        <Sheet
            visible
            onClose={pending ? () => {} : onClose}
            dismissable={!pending}
            title={name}
            subtitle={open ? 'Open this day' : 'Closed all day'}
            footer={save}
        >
            {fields}
        </Sheet>
    );
}

const styles = StyleSheet.create({
    stack: { gap: space[4] },
    beside: { flexDirection: 'row', alignItems: 'flex-start', gap: space[4] },
    // A width, not a flex: turning a stack into a row, Yoga keeps the height it had measured as the flex basis.
    half: { width: '50%', flexShrink: 1, minWidth: 0 },
    editor: { gap: space[4] },
    times: { flexDirection: 'row', gap: space[3] },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        minHeight: size.row + space[2],
        paddingHorizontal: space[4],
        paddingVertical: space[2],
    },
    pressed: { backgroundColor: color.surface2 },
    rowText: { flex: 1, gap: space[0.5] },
    note: { paddingHorizontal: space[1] },
    switchRow: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: size.row },
});
