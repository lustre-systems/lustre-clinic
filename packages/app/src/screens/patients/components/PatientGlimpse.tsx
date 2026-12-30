import { resolveLabel } from '@lustre/shared';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { GLYPH, MoneyValue, ToothMark } from '../../../components/domain';
import { Tag } from '../../../components/ui';
import { useLocale, useT } from '../../../i18n';
import { border, color, radius, size, space, Text } from '../../../theme';
import { dateKey, formatDate, todayKey } from '../../day/time';
import { patientsApi } from '../data/api';
import { useQuery } from '../data/hooks';
import type { PatientHistoryEntry } from '../data/types';
import { GAP_LABEL } from './CustomAnswerRow';
import { displayAnswer } from './customFields';

const MARK = 40;

/** The record behind an appointment, read once and shared with the patient's own page. */
function useRecord(patientId: string) {
    return useQuery(['byId', patientId], () => patientsApi.byId(patientId)).data;
}

export type PastVisitsProps = {
    patientId: string;
    /** The visit already on the card. */
    except?: string;
    count: number;
    /** A doctor sees what was done; the desk also sees what was paid. */
    money?: boolean;
};

export function PastVisits({ patientId, except, count, money = false }: PastVisitsProps) {
    const t = useT();
    const visits = (useRecord(patientId)?.history ?? [])
        .filter((entry) => entry.visitId !== null && !entry.isOpeningBalance)
        .filter((entry) => entry.appointmentId !== except)
        .slice(0, count);
    if (visits.length === 0) return null;

    return (
        <Section title={t('Last visits')} testID="past-visits">
            {visits.map((entry, index) =>
                money ? (
                    <PaidRow key={entry.appointmentId} entry={entry} divided={index > 0} />
                ) : (
                    <DoneRow key={entry.appointmentId} entry={entry} />
                ),
            )}
        </Section>
    );
}

/** What the clinic asked and this patient answered. The app cannot tell which answer is a warning, so none is dressed as one. */
export function AboutPatient({ patientId }: { patientId: string }) {
    const t = useT();
    const locale = useLocale();
    const record = useRecord(patientId);
    const answers = record?.patient?.custom;
    const questions = useQuery(['questions'], () => patientsApi.listQuestions()).data ?? [];
    if (!answers) return null;

    const known = questions.flatMap((question) => {
        const answer = displayAnswer(question, answers[question.key]);
        const gap = record?.questionnaireGaps.find((row) => row.key === question.key)?.reason;
        return answer === null ? [] : [{ question, answer, gap: gap && GAP_LABEL[gap] }];
    });
    if (known.length === 0) return null;

    return (
        <Section title={t('About the patient')} testID="about-patient">
            {known.map(({ question, answer, gap }, index) => (
                <View key={question.key} style={[styles.fact, index > 0 && styles.divided]}>
                    <Text variant="body" tone="muted" style={styles.grow}>
                        {resolveLabel(question, locale)}
                    </Text>
                    <Text variant="body" weight="semibold" style={styles.answer}>
                        {question.kind === 'boolean' ? t(answer) : answer}
                    </Text>
                    {gap ? (
                        <Tag tone="muted" variant="filled">
                            {gap}
                        </Tag>
                    ) : null}
                </View>
            ))}
        </Section>
    );
}

function Section({ title, testID, children }: { title: string; testID: string; children: ReactNode }) {
    return (
        <View testID={testID}>
            <Text variant="headline" weight="semibold" style={styles.title}>
                {title}
            </Text>
            {children}
        </View>
    );
}

function workOf(entry: PatientHistoryEntry, t: (copy: string) => string): string {
    if (entry.procedures.length === 0) return t('No procedures recorded');
    return entry.procedures.map(({ name, tooth }) => (tooth ? `${name}, ${tooth}` : name)).join(' · ');
}

function whenOf(entry: PatientHistoryEntry, t: (copy: string) => string): string {
    if (entry.dateUnknown) return t('Before migration');
    const day = dateKey(entry.startsAt);
    const year = day.slice(0, 4);
    return year === todayKey().slice(0, 4) ? formatDate(day) : `${formatDate(day)} ${year}`;
}

function DoneRow({ entry }: { entry: PatientHistoryEntry }) {
    const t = useT();
    const tooth = entry.procedures.some((procedure) => procedure.tooth !== null);
    return (
        <View style={styles.done}>
            <View style={styles.mark}>
                {tooth ? (
                    <ToothMark size={18} stroke={color.ink} />
                ) : (
                    <GLYPH.procedure size={17} color={color.ink2} strokeWidth={2} />
                )}
            </View>
            <View style={styles.grow}>
                <Text variant="body" weight="semibold" numberOfLines={1}>
                    {workOf(entry, t)}
                </Text>
                <Text variant="subhead" tone="muted">
                    {whenOf(entry, t)}
                </Text>
            </View>
        </View>
    );
}

function PaidRow({ entry, divided }: { entry: PatientHistoryEntry; divided: boolean }) {
    const t = useT();
    const owed = entry.balance ?? 0;
    return (
        <View style={[styles.paid, divided && styles.divided]}>
            <View style={styles.grow}>
                <Text variant="callout" weight="semibold" numberOfLines={1}>
                    {workOf(entry, t)}
                </Text>
                <Text variant="footnote" tone="muted">
                    {whenOf(entry, t)}
                </Text>
            </View>
            {entry.chargedTotal === null ? null : (
                <View style={styles.amounts}>
                    <MoneyValue
                        piastres={entry.chargedTotal}
                        variant="callout"
                        weight="semibold"
                        showCurrency={false}
                    />
                    {owed > 0 ? (
                        <View style={styles.owed}>
                            <MoneyValue piastres={owed} variant="footnote" tone="due" showCurrency={false} />
                            <Text variant="footnote" tone="due">
                                {t('due')}
                            </Text>
                        </View>
                    ) : entry.balance === null ? null : (
                        <Text variant="footnote" tone="successText">
                            {t('Paid in full')}
                        </Text>
                    )}
                </View>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    title: { paddingBottom: space[1.5] },
    grow: { flex: 1, minWidth: 0 },
    divided: { borderTopWidth: border.hair, borderTopColor: color.line },
    fact: { flexDirection: 'row', alignItems: 'center', gap: space[4], minHeight: size.control },
    answer: { flexShrink: 1, textAlign: 'right' },
    done: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 50 },
    mark: {
        width: MARK,
        height: MARK,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radius.lg,
        backgroundColor: color.canvas,
    },
    paid: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[2.5] },
    amounts: { alignItems: 'flex-end' },
    owed: { flexDirection: 'row', alignItems: 'baseline', gap: space[1] },
});
