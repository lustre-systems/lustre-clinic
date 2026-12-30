import { memo, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { serverNow } from '../../api/serverClock';
import {
    Banner,
    Button,
    PushView,
    RefreshView,
    SplitPanes,
    useAfterSheet,
    usePanes,
    usePullToRefresh,
} from '../../components/ui';
import { StatusToast, useToast } from '../../feedback';
import { useT } from '../../i18n';
import { LicenseBanner } from '../../license/LicenseBanner';
import { isOpen, rendered, useRouteStack } from '../../navigation';
import { usePaneVisible } from '../../shell/paneVisible';
import { UNSAVED_COPY, useUnsavedGuard } from '../../shell/unsaved';
import { color, size, space } from '../../theme';
import { procedureLabel } from './agenda';
import { CALENDAR_CLOSED, type CalendarState, closeCalendar, openCalendar } from './calendar';
import { type Standing, splitDoctorDay } from './chair';
import { BeforeThis } from './components/Agenda';
import { BookingScreen } from './components/BookingScreen';
import { CalendarSheet } from './components/CalendarSheet';
import { ChairCard, type ChairCardKind, ChairStrip } from './components/Chair';
import { ClosedDay } from './components/ClosedDay';
import { DayHeader } from './components/DayHeader';
import { useDayLastDone } from './components/DayLastDone';
import { DayEmpty, DayError, DaySkeleton } from './components/DayStates';
import { type DayTab, DayTabs, useReminderLists } from './components/DayTabs';
import { AfterThis } from './components/DoctorAgenda';
import { DoctorVisitSheet } from './components/DoctorVisitSheet';
import { FinishSheet } from './components/FinishSheet';
import { ClockIcon } from './components/icons';
import { Reminders } from './components/Reminders';
import { VisitScreen } from './components/VisitScreen';
import { pickBranch, scheduledBranch, usePickedBranch } from './currentBranch';
import type { OpenBookingRequest } from './DayScreen';
import {
    type Appointment,
    api,
    checkInTimes,
    useLocalMutation,
    useLocalQuery,
    type Visit,
    visitForAppointment,
} from './data';
import { describeError } from './errors';
import { finishPress } from './finish';
import { isClosed } from './hours';
import { formatMoney } from './money';
import { busiestBranch, holdsSlot } from './month';
import { draftFor } from './patientDraft';
import { SelectedAppointmentContext } from './selected';
import { todayKey } from './time';
import { useNowMinutes } from './useNow';

type DoctorDayScreenProps = {
    onOpenRecord: (patientId: string) => void;
    open?: OpenBookingRequest;
    onReturn?: (said?: string) => void;
    goHome?: number;
    onExtendLicense?: () => void;
};

function DoctorDayScreenView({
    onOpenRecord,
    open,
    onReturn,
    goHome = 0,
    onExtendLicense,
}: DoctorDayScreenProps) {
    const t = useT();
    const [dateKey, setDateKey] = useState(todayKey);
    const [tab, setTab] = useState<DayTab>('day');
    const branchId = usePickedBranch();
    const [calendar, setCalendar] = useState<CalendarState>(CALENDAR_CLOSED);
    const [seenHome, setSeenHome] = useState(goHome);
    const [opened, setOpened] = useState<{ appointment: Appointment | null; sheet: boolean }>({
        appointment: null,
        sheet: false,
    });
    const { toast, showToast, hideToast } = useToast();
    const [editing, setEditing] = useState<{
        appointment: Appointment;
        visit: Visit;
        standing: Standing;
        finishing: boolean;
        seq: number;
    } | null>(null);
    const [asking, setAsking] = useState<{ appointment: Appointment | null; open: boolean }>({
        appointment: null,
        open: false,
    });
    const [moving, setMoving] = useState<Appointment | null>(null);
    const [seenOpen, setSeenOpen] = useState(open?.seq ?? 0);
    const routes = useRouteStack<'treatment' | 'reschedule' | 'booking'>({
        atRoot: () => {
            if (!panes.wide || !opened.sheet) return false;
            closePanel();
            return true;
        },
        backFrom: (route) => route === 'booking' && returnToRecord(),
    });
    const loadVisit = useLocalMutation(visitForAppointment);
    const panes = usePanes();
    const unsaved = useUnsavedGuard();
    const tabVisible = usePaneVisible();
    const showingNow = useRef<string | null>(null);
    const sheetDone = useAfterSheet(panes.wide);

    function closePanel() {
        setOpened((current) => ({ ...current, sheet: false }));
    }

    function returnToRecord(said?: string): boolean {
        if (!onReturn) return false;
        routes.clear();
        onReturn(said);
        return true;
    }

    if (open && open.seq !== seenOpen) {
        setSeenOpen(open.seq);
        closePanel();
        setAsking((current) => ({ ...current, open: false }));
        routes.resetTo('booking');
    }

    if (goHome !== seenHome) {
        setSeenHome(goHome);
        closePanel();
        setAsking((current) => ({ ...current, open: false }));
        setCalendar(closeCalendar);
        setTab('day');
        routes.popToRoot();
    }

    const nowMinutes = useNowMinutes();

    const schedule = useLocalQuery('schedule', api.schedule);
    const branches = useLocalQuery('branches', api.branches);
    const settings = useLocalQuery('settings', api.settings);
    const day = useLocalQuery(`day:${dateKey}`, () => api.byDate(dateKey));
    const reminders = useReminderLists();
    const history = useDayLastDone({
        goHome,
        covered: routes.stack.open.length > 0 || toast.visible,
        onOpenRecord,
        onChanged: () => day.refetch(),
    });
    const clinicDay = day.data ?? [];
    const branch =
        branchId ??
        scheduledBranch(dateKey, schedule.data) ??
        busiestBranch(clinicDay.filter(holdsSlot), null) ??
        branches.data?.[0]?.id ??
        null;

    const appointments = useMemo(
        () => clinicDay.filter((row) => row.branchId === branch && row.status !== 'cancelled'),
        [clinicDay, branch],
    );
    const closed = isClosed(dateKey, schedule.data, branch);
    const isToday = dateKey === todayKey();

    const away = clinicDay.filter((row) => row.branchId !== branch && holdsSlot(row));
    const awayId = busiestBranch(away, null);
    const awayName = (branches.data ?? []).find((row) => row.id === awayId)?.name;
    const elsewhere =
        awayId && awayName
            ? {
                  name: awayName,
                  count: away.filter((row) => row.branchId === awayId).length,
                  onGo: () => pickBranch(awayId),
              }
            : undefined;

    const checkedInIds = useMemo(
        () =>
            appointments
                .filter((row) => row.status === 'checked_in')
                .map((row) => row.id)
                .sort(),
        [appointments],
    );
    const arrivals = useLocalQuery(`arrivals:${checkedInIds.join(',')}`, () => checkInTimes(checkedInIds), {
        enabled: checkedInIds.length > 0,
    });

    const seatFor = (id: string) => arrivals.data?.inChairAt.get(id) ?? arrivals.data?.checkedInAt.get(id);

    const reads = [day, schedule, branches, reminders.visits, reminders.followUp.query, arrivals];
    const pull = usePullToRefresh(
        () => {
            day.refetch();
            schedule.refetch();
            branches.refetch();
            reminders.visits.refetch();
            reminders.followUp.query.refetch();
            if (checkedInIds.length > 0) arrivals.refetch();
        },
        reads.some((read) => read.refreshing || read.status === 'loading'),
    );

    const { chair, headline, strip, list, past } = useMemo(
        () => splitDoctorDay(appointments, arrivals.data?.checkedInAt),
        [appointments, arrivals.data],
    );

    const finish = useLocalMutation(api.awaitPayment);
    const [finishing, setFinishing] = useState<string | null>(null);
    const finishingId = finish.pending ? finishing : null;

    const kind: ChairCardKind =
        headline === null
            ? 'next'
            : headline === chair
              ? 'chair'
              : headline.status === 'checked_in'
                ? 'waiting'
                : 'next';

    function blocked(): boolean {
        if (!unsaved()) return false;
        showToast(UNSAVED_COPY, 'note');
        return true;
    }

    function clearPane() {
        if (!panes.wide) return;
        routes.popToRoot();
        history.close();
    }

    function openVisit(appointment: Appointment) {
        if (blocked()) return;
        clearPane();
        setOpened({ appointment, sheet: true });
    }

    const pickDay = (nextDate: string, nextBranch: string | null) => {
        setDateKey(nextDate);
        if (nextBranch) pickBranch(nextBranch);
    };

    function standingOf(appointment: Appointment): Standing {
        if (appointment.status === 'done' || !isToday) return 'finished';
        if (appointment.status === 'awaiting_payment') return 'desk';
        return chair?.id === appointment.id ? 'chair' : 'waiting';
    }

    const closeFinishSheet = () => setAsking((current) => ({ ...current, open: false }));

    function recordVisit(appointment: Appointment, finishing = false) {
        if (loadVisit.pending) return;
        if (blocked()) {
            closeFinishSheet();
            return;
        }
        const from = showingNow.current;
        loadVisit.mutate(appointment.id, {
            onSuccess: (loaded) => {
                const since = showingNow.current;
                if ((since !== null && since !== from) || blocked()) {
                    closeFinishSheet();
                    return;
                }
                if (!loaded) {
                    closeFinishSheet();
                    showToast('This visit could not be found', 'problem');
                    return;
                }
                setEditing((current) => ({
                    appointment,
                    visit: loaded,
                    standing: standingOf(appointment),
                    finishing,
                    seq: (current?.seq ?? 0) + 1,
                }));
                closePanel();
                closeFinishSheet();
                if (panes.wide) history.close();
                sheetDone.after(() => routes.resetTo('treatment'));
            },
            onError: closeFinishSheet,
        });
    }

    function editBooking(appointment: Appointment) {
        setMoving(appointment);
        closePanel();
        sheetDone.after(() => routes.resetTo('reschedule'));
    }

    function pressFinish(appointment: Appointment) {
        if (blocked()) return;
        const press = finishPress(settings.data?.askToEditOnFinish, finish.pending || loadVisit.pending);
        if (press === 'finish') finishVisit(appointment);
        if (press === 'ask') setAsking({ appointment, open: true });
    }

    function finishVisit(appointment: Appointment) {
        if (finish.pending) return;
        setFinishing(appointment.id);
        finish.mutate(appointment.id, {
            onSuccess: () => {
                if (showingNow.current === appointment.id && !unsaved()) {
                    closePanel();
                    clearPane();
                }
                showToast(t('{name} is at the desk', { name: appointment.patient.name }));
                day.refetch();
            },
        });
    }

    function minutesIn(appointment: Appointment | null): number | null {
        if (!isToday || !appointment) return null;
        const since =
            chair?.id === appointment.id
                ? seatFor(appointment.id)
                : arrivals.data?.checkedInAt.get(appointment.id);
        return since === undefined
            ? null
            : Math.max(Math.floor((serverNow() - Date.parse(since)) / 60_000), 0);
    }

    function shownAppointment(): string | null {
        if (history.showing) return history.showing;
        if (routes.current === 'treatment') return editing?.appointment.id ?? null;
        if (routes.current === 'reschedule') return moving?.id ?? null;
        return opened.sheet ? (opened.appointment?.id ?? null) : null;
    }

    const showing = shownAppointment();
    showingNow.current = showing;
    const dayPane = (
        <SelectedAppointmentContext.Provider value={panes.wide ? showing : null}>
            <DayHeader
                dateKey={dateKey}
                branches={branches.data ?? []}
                branchId={branch}
                onPickBranch={pickBranch}
                onOpenCalendar={() => setCalendar(openCalendar)}
                history={history.button}
            />

            <LicenseBanner onExtend={onExtendLicense} />

            <DayTabs
                tab={tab}
                onChange={setTab}
                dateKey={dateKey}
                appointments={appointments.length}
                reminders={reminders}
            />

            {day.status === 'error' && day.error && appointments.length > 0 ? (
                <Banner
                    tone="offline"
                    live
                    message={t('{problem} — showing the day as it was.', {
                        problem: describeError(day.error, 'day').title,
                    })}
                />
            ) : null}
            {schedule.error !== null && schedule.status !== 'success' ? (
                <Banner
                    tone="warning"
                    message="Opening hours could not be loaded — showing the usual hours."
                    action={
                        <Button
                            label="Try again"
                            variant="text"
                            size="md"
                            onPress={schedule.refetch}
                            loading={schedule.status === 'loading'}
                        />
                    }
                />
            ) : null}
            {finish.error ? <Banner tone="warning" message={describeError(finish.error).title} /> : null}
            {loadVisit.error ? (
                <Banner
                    tone="warning"
                    message={t('{problem} — the visit could not be opened.', {
                        problem: describeError(loadVisit.error).title,
                    })}
                />
            ) : null}

            <View style={styles.body}>
                {tab === 'reminders' ? (
                    <Reminders
                        query={reminders.visits}
                        followUp={reminders.followUp}
                        start="requirements"
                        pull={pull}
                        onOpenRecord={onOpenRecord}
                    />
                ) : day.status === 'loading' ? (
                    <DaySkeleton />
                ) : day.status === 'error' && day.error && appointments.length === 0 ? (
                    <RefreshView pull={pull}>
                        <DayError error={day.error} onRetry={day.refetch} />
                    </RefreshView>
                ) : closed ? (
                    <ClosedDay
                        dateKey={dateKey}
                        appointments={appointments}
                        chairId={isToday ? (chair?.id ?? null) : null}
                        onSelect={openVisit}
                        pull={pull}
                    />
                ) : appointments.length === 0 ? (
                    <RefreshView pull={pull}>
                        <DayEmpty past={dateKey < todayKey()} elsewhere={elsewhere} />
                    </RefreshView>
                ) : (
                    <ScrollView
                        contentContainerStyle={[
                            styles.agenda,
                            { paddingBottom: Math.max(size.nav, panes.foot + space[4]) },
                        ]}
                        showsVerticalScrollIndicator={false}
                        refreshControl={pull.refreshControl}
                        {...pull.scrollProps}
                        testID="doctor-agenda"
                    >
                        {isToday ? <BeforeThis appointments={past} onSelect={openVisit} /> : null}

                        {isToday && strip ? (
                            <ChairStrip
                                appointment={strip}
                                procedure={procedureLabel(strip)}
                                seatedAt={seatFor(strip.id)}
                                finishing={finishingId === strip.id}
                                onOpen={openVisit}
                                onOpenRecord={onOpenRecord}
                                onFinish={pressFinish}
                            />
                        ) : null}

                        {isToday ? (
                            <ChairCard
                                appointment={headline}
                                kind={kind}
                                nowMinutes={nowMinutes}
                                procedure={headline ? procedureLabel(headline) : undefined}
                                checkedInAt={
                                    headline ? arrivals.data?.checkedInAt.get(headline.id) : undefined
                                }
                                seatedAt={headline ? seatFor(headline.id) : undefined}
                                finishing={finishingId === headline?.id}
                                onOpenRecord={onOpenRecord}
                                onOpen={openVisit}
                                onFinish={pressFinish}
                            />
                        ) : null}

                        <AfterThis
                            appointments={isToday ? list : appointments}
                            relativeToNow={isToday}
                            onSelect={openVisit}
                        />
                    </ScrollView>
                )}
            </View>
        </SelectedAppointmentContext.Provider>
    );

    return (
        <View style={styles.screen}>
            <SplitPanes
                list={dayPane}
                emptyTitle="Nothing open"
                emptyBody="Pick an appointment and it opens here."
                emptyIcon={<ClockIcon size={22} stroke={color.ink2} />}
                covered={opened.sheet}
            />

            <CalendarSheet
                key={`calendar:${calendar.seq}`}
                visible={calendar.open}
                selected={dateKey}
                schedule={schedule.data}
                branches={branches.data ?? []}
                branchId={branch}
                onPick={pickDay}
                onClose={() => setCalendar(closeCalendar)}
            />

            <DoctorVisitSheet
                visible={opened.sheet && (panes.wide || tabVisible)}
                appointment={clinicDay.find((row) => row.id === opened.appointment?.id) ?? opened.appointment}
                onChanged={day.refetch}
                inChair={isToday && chair !== null && chair.id === opened.appointment?.id}
                minutesIn={minutesIn(opened.appointment)}
                onClose={closePanel}
                onOpenRecord={(appointment) => {
                    closePanel();
                    onOpenRecord(appointment.patientId);
                }}
                onRecord={recordVisit}
                onEditBooking={editBooking}
                recording={loadVisit.pending}
                onClosed={sheetDone.closed}
            />

            <FinishSheet
                visible={asking.open}
                patientName={asking.appointment?.patient.name ?? ''}
                loading={loadVisit.pending}
                onEdit={() => {
                    if (asking.appointment) recordVisit(asking.appointment, true);
                }}
                onFinish={() => {
                    closeFinishSheet();
                    if (asking.appointment) finishVisit(asking.appointment);
                }}
                onClose={closeFinishSheet}
                onClosed={sheetDone.closed}
            />

            {rendered(routes.stack).map(({ id, route }, index) => (
                <PushView
                    key={id}
                    beside
                    visible={isOpen(routes.stack, index)}
                    onClosed={routes.settled}
                    testID={`doctor-${route}-page`}
                >
                    {route === 'booking' && open ? (
                        <BookingScreen
                            patient={draftFor(open.patient)}
                            timing={open.timing}
                            branchId={branch}
                            branches={branches.data ?? []}
                            schedule={schedule.data}
                            durationOptions={settings.data?.durationOptions ?? [15, 30, 45]}
                            defaultDuration={settings.data?.defaultDuration ?? 30}
                            dateKey={dateKey}
                            nowMinutes={nowMinutes}
                            onBack={routes.back}
                            onBooked={(message) => {
                                day.refetch();
                                if (returnToRecord(message)) return;
                                routes.popToRoot();
                                showToast(message);
                            }}
                        />
                    ) : null}

                    {route === 'reschedule' && moving ? (
                        <BookingScreen
                            key={`reschedule:${moving.id}`}
                            patient={draftFor(moving.patient)}
                            rescheduling={moving}
                            branchId={moving.branchId}
                            branches={branches.data ?? []}
                            schedule={schedule.data}
                            durationOptions={settings.data?.durationOptions ?? [15, 30, 45]}
                            defaultDuration={moving.durationMinutes}
                            dateKey={dateKey}
                            nowMinutes={nowMinutes}
                            onBack={routes.pop}
                            onBooked={(message, tone) => {
                                routes.popToRoot();
                                showToast(message, tone);
                                day.refetch();
                            }}
                        />
                    ) : null}

                    {route === 'treatment' && editing ? (
                        <VisitScreen
                            key={`visit:${editing.seq}`}
                            appointment={editing.appointment}
                            visit={editing.visit}
                            mode="checkout"
                            standing={editing.standing}
                            finishing={editing.finishing}
                            onBack={routes.pop}
                            onConfirm={(priced) => {
                                routes.popToRoot();
                                showToast(
                                    t('Saved · {amount}', { amount: formatMoney(priced.chargedTotal ?? 0) }),
                                );
                                day.refetch();
                            }}
                            onSentToDesk={(message) => {
                                routes.popToRoot();
                                showToast(message);
                                day.refetch();
                            }}
                        />
                    ) : null}
                </PushView>
            ))}

            {history.layer}

            <StatusToast toast={toast} onDismiss={hideToast} />
        </View>
    );
}

export const DoctorDayScreen = memo(DoctorDayScreenView);

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: color.canvas },
    body: { flex: 1 },
    agenda: { gap: space[3] },
});
