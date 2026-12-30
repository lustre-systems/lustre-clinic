import { memo, useRef, useState } from 'react';
import { PushView, SplitPanes, usePanes } from '../../components/ui';
import { StatusToast, useToast } from '../../feedback';
import { beneath, isOpen, isTop, rendered, useRouteStack } from '../../navigation';
import type { PatientTarget } from '../../shell/routes';
import { UNSAVED_COPY, useUnsavedGuard } from '../../shell/unsaved';
import { color } from '../../theme';
import { ReschedulePage, VisitPage } from '../day';
import { PatientsIcon } from './components/icons';
import { useFollowServerChanges, useInvalidatePatients } from './data/hooks';
import { OldVisitScreen } from './OldVisitScreen';
import { PatientEditScreen } from './PatientEditScreen';
import { PatientListScreen } from './PatientListScreen';
import { PatientRecordScreen } from './PatientRecordScreen';
import type { PatientPrefill } from './patientForm';

type Route =
    | { name: 'record'; patientId: string; backLabel?: string }
    | { name: 'edit'; patientId?: string; prefill?: PatientPrefill; selfFill?: boolean }
    | { name: 'visit'; appointmentId: string; visitId: string }
    | { name: 'reschedule'; appointmentId: string }
    | { name: 'oldVisit'; patientId: string };

export type OpenRecordRequest = {
    patientId: string;
    seq: number;
    backLabel?: string;
};

type PatientsClusterProps = {
    open?: OpenRecordRequest;
    goHome?: number;
    onBook: (patient: PatientTarget) => void;
};

function PatientsClusterView({ open, goHome = 0, onBook }: PatientsClusterProps) {
    const [seen, setSeen] = useState(0);
    const [seenHome, setSeenHome] = useState(goHome);
    const [saving, setSaving] = useState(false);
    const [read, setRead] = useState(0);
    const [notice, setNotice] = useState<{ seq: number; message: string } | undefined>(undefined);
    const invalidate = useInvalidatePatients();
    useFollowServerChanges();

    const panes = usePanes();
    const unsaved = useUnsavedGuard();
    const { toast, showToast, hideToast } = useToast();
    const routes = useRouteStack<Route>({ locked: saving });

    const live = useRef(routes.stack);
    live.current = routes.stack;

    const reread = () => {
        invalidate();
        setRead((n) => n + 1);
    };

    if (open && open.seq !== seen) {
        setSeen(open.seq);
        if (panes.wide && (saving || unsaved())) showToast(UNSAVED_COPY, 'note');
        else routes.resetTo({ name: 'record', patientId: open.patientId, backLabel: open.backLabel });
    }

    if (goHome !== seenHome) {
        setSeenHome(goHome);
        if (!saving) routes.popToRoot();
    }

    const shown = routes.stack.open.findLast((entry) => entry.route.name === 'record')?.route;
    const shownPatient = panes.wide && shown?.name === 'record' ? shown.patientId : null;

    function openRecord(patientId: string) {
        if (!panes.wide) {
            routes.push({ name: 'record', patientId });
            return;
        }
        if (saving || unsaved()) {
            showToast(UNSAVED_COPY, 'note');
            return;
        }
        if (routes.current?.name === 'record' && routes.current.patientId === patientId) return;
        routes.resetTo({ name: 'record', patientId });
    }

    function afterSave(id: number, patientId: string) {
        reread();
        const stack = live.current;
        if (!isTop(stack, id)) return;
        const under = beneath(stack);
        if (under?.name === 'record' && under.patientId === patientId) routes.pop();
        else routes.replaceTop({ name: 'record', patientId });
    }

    return (
        <>
            <SplitPanes
                list={
                    <PatientListScreen
                        goHome={goHome}
                        selectedId={shownPatient}
                        onOpen={openRecord}
                        onNewPatient={(prefill) => routes.push({ name: 'edit', prefill })}
                    />
                }
                emptyTitle="Nothing open"
                emptyBody="Pick a patient and their record opens here."
                emptyIcon={<PatientsIcon size={22} stroke={color.ink2} />}
            />

            {rendered(routes.stack).map(({ id, route }, index) => (
                <PushView
                    key={id}
                    beside
                    broad={route.name === 'record'}
                    visible={isOpen(routes.stack, index)}
                    onClosed={routes.settled}
                    testID={`patients-${route.name}`}
                >
                    {route.name === 'record' ? (
                        <PatientRecordScreen
                            key={`record:${route.patientId}:${read}`}
                            patientId={route.patientId}
                            backLabel={route.backLabel}
                            onBack={routes.pop}
                            onEdit={() => routes.push({ name: 'edit', patientId: route.patientId })}
                            onSelfFill={() =>
                                routes.push({ name: 'edit', patientId: route.patientId, selfFill: true })
                            }
                            onBook={onBook}
                            onOldVisit={() => routes.push({ name: 'oldVisit', patientId: route.patientId })}
                            notice={notice}
                            onOpenVisit={(entry) => {
                                if (entry.status === 'booked') {
                                    routes.push({ name: 'reschedule', appointmentId: entry.appointmentId });
                                    return;
                                }
                                if (!entry.visitId) return;
                                routes.push({
                                    name: 'visit',
                                    appointmentId: entry.appointmentId,
                                    visitId: entry.visitId,
                                });
                            }}
                        />
                    ) : null}

                    {route.name === 'edit' ? (
                        <PatientEditScreen
                            key={`edit:${route.patientId ?? 'new'}`}
                            patientId={route.patientId}
                            prefill={route.prefill}
                            selfFill={route.selfFill}
                            onCancel={routes.pop}
                            onSavingChange={setSaving}
                            onSaved={(saved) => afterSave(id, saved)}
                        />
                    ) : null}

                    {route.name === 'visit' ? (
                        <VisitPage
                            key={`visit:${route.visitId}`}
                            appointmentId={route.appointmentId}
                            visitId={route.visitId}
                            onClose={routes.pop}
                            onChanged={reread}
                        />
                    ) : null}

                    {route.name === 'oldVisit' ? (
                        <OldVisitScreen
                            key={`oldVisit:${route.patientId}`}
                            patientId={route.patientId}
                            onBack={routes.pop}
                            onSavingChange={setSaving}
                            onRecorded={(message) => {
                                setNotice((last) => ({ seq: (last?.seq ?? 0) + 1, message }));
                                if (isTop(live.current, id)) routes.pop();
                            }}
                        />
                    ) : null}

                    {route.name === 'reschedule' ? (
                        <ReschedulePage
                            key={`reschedule:${route.appointmentId}`}
                            appointmentId={route.appointmentId}
                            onClose={routes.pop}
                            onChanged={reread}
                        />
                    ) : null}
                </PushView>
            ))}

            <StatusToast toast={toast} onDismiss={hideToast} />
        </>
    );
}

export const PatientsCluster = memo(PatientsClusterView);
