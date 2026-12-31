// biome-ignore lint/style/noRestrictedImports: schedules the tab warm-up through `InteractionManager` and cancels it on cleanup — work deliberately deferred past the first paint; also writes the What's new seen marker to storage once the walkthrough is shown
import { useCallback, useEffect, useRef, useState } from 'react';
import { InteractionManager, StyleSheet, View } from 'react-native';
import { useConnection, useCredential, useDeviceBackend } from '../api';
import { BottomTabBar, FloatingTabs, GLYPH, showsStats, type TabKey } from '../components/domain';
import { ErrorBoundary, useHardwareBack, usePanes } from '../components/ui';
import { StatusToast, useToast } from '../feedback';
import { LicenseGateScreen, useLicenseShell } from '../license';
import {
    useAlarmOpen,
    useArrivalNotices,
    useReminderNudges,
    useVisitCompletedNotices,
    useVisitFinishAction,
} from '../notifications';
import { RecoveryCodeNudge } from '../recovery';
import { noteScreen, renderErrorReporter, useCrashReportRole } from '../reporting';
import { DayScreen, DoctorDayScreen, type OpenBookingRequest, useSavedScheduleWriter } from '../screens/day';
import { type OpenRecordRequest, PatientsCluster, useInvalidatePatients } from '../screens/patients';
import { phoneFilter, SettingsScreen, slidesFor, WhatsNew } from '../screens/settings';
import { StatsScreen } from '../screens/stats';
import { color } from '../theme';
import { useTunnelRest, useTunnelSync, useTunnelWatch } from '../tunnel';
import { ApkUpdateBanner } from './ApkUpdateBanner';
import { BackupsNudge } from './BackupsNudge';
import { type BackStack, type BackStacks, backFromRoot, createBackStacks } from './backStack';
import { JoinSheet } from './JoinSheet';
import { NotificationsBanner } from './NotificationsBanner';
import { OfflineScreen } from './OfflineScreen';
import { ProvisionScreen } from './ProvisionScreen';
import { PaneVisibleContext } from './paneVisible';
import {
    ALL_TABS,
    ask,
    type BookingTiming,
    bumpHome,
    type HomeSignals,
    NO_HOME,
    nextRoute,
    type PatientTarget,
    type ShellRoute,
} from './routes';
import { TabsHiddenContext } from './tabsHidden';
import { createUnsavedGuard, UNSAVED_COPY, UnsavedContext, type UnsavedGuard } from './unsaved';
import { BackStackContext } from './useBackHandler';
import { useClinicClock } from './useClinicClock';
import { useDailyDriveBackup } from './useDailyDriveBackup';
import { useRole } from './useRole';
import { dismissLaunchWhatsNew, markLaunchWhatsNewSeen, useLaunchWhatsNew } from './whatsNewStore';

export function AppShell() {
    useClinicClock();
    const [tab, setTab] = useState<TabKey>('day');
    const { hydrated: roleReady, role, granted } = useRole();
    const stats = showsStats(granted, granted ?? role);
    const { refusal } = useCredential();
    if (!stats && tab === 'stats') setTab('day');
    const [visited, setVisited] = useState<TabKey[]>(['day']);
    const [booking, setBooking] = useState(false);
    const [record, setRecord] = useState<OpenRecordRequest | undefined>(undefined);
    const [booked, setBooked] = useState<OpenBookingRequest | undefined>(undefined);
    const [home, setHome] = useState<HomeSignals>(NO_HOME);
    const [remindersAsked, setRemindersAsked] = useState(0);
    const { toast, showToast, hideToast } = useToast();
    const refuse = useCallback((reason: string) => showToast(reason, 'note'), [showToast]);
    const [licenseAsked, setLicenseAsked] = useState(0);
    const [recoveryAsked, setRecoveryAsked] = useState(0);

    const { bar, wide } = usePanes();
    const [dayGuard] = useState(createUnsavedGuard);
    const [bookingAsked, setBookingAsked] = useState(0);
    const [tabsHidden, setTabsHidden] = useState(0);
    const hideTabs = useCallback((by: 1 | -1) => setTabsHidden((count) => count + by), []);
    const local = useDeviceBackend().backend === 'local';
    useDailyDriveBackup(local);
    useReminderNudges(roleReady && role === 'secretary' && (granted !== 'admin' || local));
    useVisitCompletedNotices(roleReady ? role : null);
    useVisitFinishAction(roleReady ? role : null);
    useArrivalNotices(roleReady ? role : null);
    useCrashReportRole(role);
    useTunnelSync();
    useTunnelRest();
    useTunnelWatch();

    const { status } = useConnection();
    const [route, setRoute] = useState<ShellRoute>('app');
    const wanted = nextRoute(route, status);
    if (wanted !== route) setRoute(wanted);
    const disconnected = route === 'offline';
    const license = useLicenseShell(refuse);
    const outdated = !disconnected && license.gate === 'update';
    const refused = !disconnected && !outdated && refusal !== 'none';
    const locked = !disconnected && !refused && (license.gate === 'lock' || license.gate === 'waiting');
    const away = disconnected || outdated || refused || locked;

    useSavedScheduleWriter(roleReady && refusal === 'none');

    const launch = useLaunchWhatsNew();
    const launchSlides = slidesFor(launch.versions, phoneFilter(role, local || granted === 'admin'));
    const launchShown = !away && launch.open && launchSlides.length > 0;
    const launchSettled = launch.hydrated && roleReady && (launchShown || launchSlides.length === 0);

    useEffect(() => {
        if (launchSettled) markLaunchWhatsNewSeen();
    }, [launchSettled]);

    useEffect(() => {
        const warm = InteractionManager.runAfterInteractions(() => setVisited([...ALL_TABS]));
        return () => warm.cancel();
    }, []);

    const reveal = useCallback((next: TabKey) => {
        noteScreen(next);
        setTab(next);
        setVisited((current) => (current.includes(next) ? current : [...current, next]));
    }, []);

    function open(next: TabKey) {
        setBooking(false);
        if (next === tab) {
            setHome((current) => bumpHome(current, next));
            return;
        }
        reveal(next);
    }

    const askBooking = useCallback(() => {
        reveal('day');
        setBookingAsked((n) => n + 1);
    }, [reveal]);

    const openReminders = useCallback(() => {
        setBooking(false);
        reveal('day');
        setRemindersAsked((n) => n + 1);
    }, [reveal]);
    useAlarmOpen(openReminders, roleReady);

    const openRecord = useCallback(
        (patientId: string, backLabel?: string, said?: string) => {
            setRecord((current) => ask(current, { patientId, backLabel }));
            reveal('patients');
            setBooking(false);
            if (said) showToast(said);
        },
        [reveal, showToast],
    );

    const openBooking = useCallback(
        (patient: PatientTarget, timing: BookingTiming) => {
            // Beside the day a record is one tap away, so its booking could replace a half-filled visit.
            if (wide && dayGuard.held()) {
                reveal('day');
                showToast(UNSAVED_COPY, 'note');
                return;
            }
            setBooked((current) => ask(current, { patient, timing }));
            reveal('day');
            setBooking(true);
        },
        [reveal, wide, dayGuard, showToast],
    );

    const invalidatePatients = useInvalidatePatients();
    const returnToRecord = useCallback(
        (said?: string) => {
            reveal('patients');
            setBooking(false);
            invalidatePatients();
            if (said) showToast(said);
        },
        [reveal, invalidatePatients, showToast],
    );

    const openLicense = useCallback(() => {
        setBooking(false);
        reveal('settings');
        setLicenseAsked((n) => n + 1);
    }, [reveal]);

    const openRecoveryCode = useCallback(() => {
        setBooking(false);
        reveal('settings');
        setRecoveryAsked((n) => n + 1);
    }, [reveal]);

    const openFromStats = useCallback((patientId: string) => openRecord(patientId, 'Stats'), [openRecord]);
    const openFromDoctorDay = useCallback((patientId: string) => openRecord(patientId, 'Day'), [openRecord]);
    const openFromDay = useCallback(
        (patientId: string, said?: string, backLabel?: string) =>
            openRecord(patientId, backLabel ?? 'Day', said),
        [openRecord],
    );
    const bookLater = useCallback((patient: PatientTarget) => openBooking(patient, 'later'), [openBooking]);

    const held = useRef<BackStacks | null>(null);
    held.current ??= createBackStacks();
    const stacks = held.current;

    useHardwareBack(true, () => {
        if (away) return false;
        if (stacks[tab].run()) return true;

        const home = backFromRoot(tab);
        if (home === null) return false;

        setBooking(false);
        reveal(home);
        return true;
    });

    if (!roleReady) return <View style={styles.root} />;

    return (
        <TabsHiddenContext.Provider value={hideTabs}>
            <View style={styles.root}>
                <View style={styles.body}>
                    <Pane
                        tab="day"
                        visible={!away && tab === 'day'}
                        mounted={visited.includes('day')}
                        back={stacks.day}
                        guard={dayGuard}
                    >
                        <NotificationsBanner />
                        {local ? <RecoveryCodeNudge onOpen={openRecoveryCode} /> : null}
                        {local ? <BackupsNudge onOpen={() => setTab('settings')} snoozable /> : null}
                        <ApkUpdateBanner />
                        {role === 'doctor' ? (
                            <DoctorDayScreen
                                key="doctor"
                                open={booked}
                                goHome={home.day}
                                onOpenRecord={openFromDoctorDay}
                                onReturn={returnToRecord}
                                onExtendLicense={openLicense}
                            />
                        ) : (
                            <DayScreen
                                key="secretary"
                                open={booked}
                                goHome={home.day}
                                showReminders={remindersAsked}
                                askBooking={bookingAsked}
                                onBookingChange={setBooking}
                                onOpenRecord={openFromDay}
                                onReturn={returnToRecord}
                                onExtendLicense={openLicense}
                            />
                        )}
                    </Pane>

                    <Pane
                        tab="patients"
                        visible={!away && tab === 'patients'}
                        mounted={visited.includes('patients')}
                        back={stacks.patients}
                    >
                        <PatientsCluster open={record} goHome={home.patients} onBook={bookLater} />
                    </Pane>

                    <Pane
                        tab="stats"
                        visible={!away && tab === 'stats'}
                        mounted={stats && visited.includes('stats')}
                        back={stacks.stats}
                    >
                        <StatsScreen
                            goHome={home.stats}
                            onScreen={!away && tab === 'stats'}
                            onOpenRecord={openFromStats}
                        />
                    </Pane>

                    <Pane
                        tab="settings"
                        visible={!away && tab === 'settings'}
                        mounted={visited.includes('settings')}
                        back={stacks.settings}
                    >
                        <SettingsScreen
                            goHome={home.settings}
                            openLicense={licenseAsked}
                            openRecoveryCode={recoveryAsked}
                        />
                    </Pane>

                    <StatusToast
                        toast={{ ...toast, visible: toast.visible && !disconnected }}
                        onDismiss={hideToast}
                        testID="shell-toast"
                    />

                    {disconnected ? <OfflineScreen /> : null}
                    {refused ? <ProvisionScreen refusal={refusal} /> : null}
                    {outdated || locked ? <LicenseGateScreen license={license} /> : null}
                    <JoinSheet offline={disconnected} onDone={showToast} />
                </View>

                {away || bar ? null : (
                    <BottomTabBar
                        active={booking && tab === 'day' ? 'patients' : tab}
                        role={granted ?? role}
                        granted={granted}
                        solo={local}
                        onChange={open}
                    />
                )}
                {!away && bar && tabsHidden === 0 ? (
                    <FloatingTabs
                        place={bar}
                        active={tab}
                        role={granted ?? role}
                        granted={granted}
                        solo={local}
                        onChange={open}
                        onBook={role === 'doctor' ? undefined : askBooking}
                    />
                ) : null}

                <WhatsNew slides={launchSlides} visible={launchShown} onDone={dismissLaunchWhatsNew} />
            </View>
        </TabsHiddenContext.Provider>
    );
}

function Pane({
    tab,
    visible,
    mounted,
    back,
    guard,
    children,
}: {
    tab: TabKey;
    visible: boolean;
    mounted: boolean;
    back: BackStack;
    /** Given where the shell itself has to ask it. */
    guard?: UnsavedGuard;
    children: React.ReactNode;
}) {
    const [ownGuard] = useState(createUnsavedGuard);
    if (!mounted) return null;
    return (
        <View style={[styles.pane, !visible && styles.hidden]} pointerEvents={visible ? 'auto' : 'none'}>
            <BackStackContext.Provider value={back}>
                <PaneVisibleContext.Provider value={visible}>
                    <UnsavedContext.Provider value={guard ?? ownGuard}>
                        <ErrorBoundary
                            title="This tab stopped"
                            message="Something on this tab went wrong. The other tabs still work — reload this one to try again."
                            icon={<GLYPH.problem size={22} color={color.ink2} strokeWidth={2} />}
                            resetKey={visible}
                            onError={renderErrorReporter(tab)}
                        >
                            {children}
                        </ErrorBoundary>
                    </UnsavedContext.Provider>
                </PaneVisibleContext.Provider>
            </BackStackContext.Provider>
        </View>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: color.canvas },
    body: { flex: 1 },
    pane: { position: 'absolute', top: 0, bottom: 0, start: 0, end: 0 },
    hidden: { display: 'none' },
});
