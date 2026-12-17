import type { LicenseStatus } from '@lustre/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { serverToday } from '../api';
import { GLYPH } from '../components/domain';
import { Button, Card, CardDivider, PushView, SectionLabel, Sheet } from '../components/ui';
import { useT } from '../i18n';
import { Pane } from '../screens/settings/components/Pane';
import { useBackHandler } from '../shell/useBackHandler';
import { color, radius, space, Text, type TextTone } from '../theme';
import { daysAfterToday, longDate, stampDate } from './format';
import { LicenseKeyScreen } from './LicenseKeyScreen';
import { LicenseScanScreen } from './LicenseScanScreen';
import { termUsed } from './license';
import { useExtendsLicense, useLicenseStatus } from './useLicense';

type Step = 'card' | 'scan' | 'key';

const TAG: Record<LicenseStatus['state'], { label: string; tone: TextTone; ground: string }> = {
    active: { label: 'ACTIVE', tone: 'successOnDark', ground: color.successOnDarkSoft },
    ending: { label: 'ENDS SOON', tone: 'dueOnDark', ground: color.dueOnDarkSoft },
    expired: { label: 'ENDED', tone: 'dueOnDark', ground: color.dueOnDarkSoft },
    missing: { label: 'NOT ACTIVE', tone: 'dueOnDark', ground: color.dueOnDarkSoft },
};

export function LicenseScreen({ onBack }: { onBack: () => void }) {
    const t = useT();
    const status = useLicenseStatus().data ?? null;
    const canExtend = useExtendsLicense();
    const [step, setStep] = useState<Step>('card');
    const [extendedTo, setExtendedTo] = useState<string | null>(null);

    useBackHandler(() => {
        if (step === 'card') return false;
        setStep('card');
        return true;
    });

    function applied(next: LicenseStatus) {
        setStep('card');
        if (next.until) setExtendedTo(next.until);
    }

    return (
        <View style={styles.root}>
            <Pane title="License" onBack={onBack} testID="license-settings">
                {status ? <StatusCard status={status} /> : null}

                {status && canExtend ? (
                    <View style={styles.actions}>
                        <Button
                            label="Scan new license code"
                            variant="accent"
                            size="lg"
                            block
                            icon={<GLYPH.scanCode size={20} color={color.inverse} strokeWidth={1.8} />}
                            onPress={() => setStep('scan')}
                            testID="license-settings-scan"
                        />
                        <Button
                            label="Type the key instead"
                            variant="text"
                            size="md"
                            style={styles.secondary}
                            onPress={() => setStep('key')}
                            testID="license-settings-type"
                        />
                    </View>
                ) : status ? (
                    <Text variant="subhead" tone="muted" style={styles.note}>
                        {t('Only the doctor’s or the admin’s phone can extend the license.')}
                    </Text>
                ) : null}

                {status && status.history.length > 0 ? <HistoryCard history={status.history} /> : null}
            </Pane>

            <PushView visible={step === 'scan'} testID="license-settings-scan-view">
                <LicenseScanScreen
                    clinicName={status?.clinicName ?? ''}
                    onBack={() => setStep('card')}
                    onApplied={applied}
                />
            </PushView>
            <PushView visible={step === 'key'} testID="license-settings-key-view">
                <LicenseKeyScreen
                    clinicId={status?.clinicId ?? ''}
                    clinicName={status?.clinicName ?? ''}
                    onBack={() => setStep('card')}
                    onApplied={applied}
                />
            </PushView>

            <ExtendedSheet until={extendedTo} onClose={() => setExtendedTo(null)} />
        </View>
    );
}

function HistoryCard({ history }: { history: LicenseStatus['history'] }) {
    const t = useT();
    const today = serverToday();
    return (
        <View style={styles.history}>
            <SectionLabel inset={false}>{t('HISTORY')}</SectionLabel>
            <Card>
                {history.map((entry, index) => (
                    <View key={`${entry.at}-${entry.until}`}>
                        {index > 0 ? <CardDivider /> : null}
                        <View style={styles.historyRow}>
                            <Text variant="callout" style={styles.historyText}>
                                {t(
                                    entry.kind === 'extended'
                                        ? 'Extended to {date}'
                                        : 'Activated until {date}',
                                    {
                                        date: longDate(entry.until),
                                    },
                                )}
                            </Text>
                            <Text variant="callout" tone="muted">
                                {stampDate(entry.at, today)}
                            </Text>
                        </View>
                    </View>
                ))}
            </Card>
        </View>
    );
}

function ExtendedSheet({ until, onClose }: { until: string | null; onClose: () => void }) {
    const t = useT();
    return (
        <Sheet visible={until !== null} onClose={onClose} testID="license-extended">
            <View style={styles.sheet}>
                <View style={styles.check}>
                    <GLYPH.check size={36} color={color.success} strokeWidth={2} />
                </View>
                <Text variant="title2" weight="semibold" style={styles.center}>
                    {t('License extended')}
                </Text>
                <Text variant="body" tone="ink2" style={styles.center}>
                    {t('Active until {date}. Every phone in the clinic picks it up by itself.', {
                        date: until ? longDate(until) : '',
                    })}
                </Text>
                <Button
                    label="Done"
                    size="lg"
                    block
                    style={styles.done}
                    onPress={onClose}
                    testID="license-extended-done"
                />
            </View>
        </Sheet>
    );
}

function StatusCard({ status }: { status: LicenseStatus }) {
    const t = useT();
    const tag = TAG[status.state];
    const ending = status.state === 'ending' || status.state === 'expired';
    const used = termUsed(status, serverToday());
    const days = status.daysLeft === null ? null : daysAfterToday(status.daysLeft);

    return (
        <View style={styles.card} testID="license-status-card">
            <View style={styles.cardTop}>
                <Text variant="eyebrow" style={styles.onDarkMuted} numberOfLines={1}>
                    {status.clinicName}
                </Text>
                <View style={[styles.tag, { backgroundColor: tag.ground }]}>
                    <Text variant="tag" tone={tag.tone}>
                        {t(tag.label)}
                    </Text>
                </View>
            </View>

            {status.until ? (
                <View style={styles.until}>
                    <Text variant="subhead" style={styles.onDarkMuted}>
                        {t(status.state === 'expired' ? 'Ended on' : 'Active until')}
                    </Text>
                    <Text variant="figure" weight="semibold" tone="inverse" script="sans">
                        {longDate(status.until)}
                    </Text>
                    {status.state === 'expired' ? (
                        <Text variant="callout" tone="dueOnDark">
                            {t('View-only until it is extended')}
                        </Text>
                    ) : days !== null ? (
                        <Text variant="callout" tone={ending ? 'dueOnDark' : 'successOnDark'}>
                            {days === 0 ? t('Last day today') : t('{days} days left', { days })}
                        </Text>
                    ) : null}
                </View>
            ) : (
                <Text variant="body" tone="inverse">
                    {t('Not activated yet')}
                </Text>
            )}

            {status.until ? (
                <View style={styles.track}>
                    <View
                        style={[
                            styles.fill,
                            { width: `${Math.round(used * 100)}%` },
                            ending ? styles.fillEnding : styles.fillActive,
                        ]}
                    />
                </View>
            ) : null}

            <View style={styles.idRow}>
                <Text variant="subhead" style={styles.onDarkMuted}>
                    {t('Clinic ID')}
                </Text>
                <Text variant="subhead" tone="inverse" script="mono" selectable>
                    {status.clinicId}
                </Text>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1 },
    card: { gap: space[3.5], padding: space[4.5], borderRadius: radius.xl2, backgroundColor: color.inkDeep },
    cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2] },
    onDarkMuted: { color: color.inkFaint },
    tag: { paddingHorizontal: space[2], paddingVertical: 3, borderRadius: radius.full },
    until: { gap: space[0.5] },
    track: { height: 6, borderRadius: radius.full, backgroundColor: color.onDarkTrack, overflow: 'hidden' },
    fill: { height: '100%', borderRadius: radius.full },
    fillEnding: { backgroundColor: color.dueOnDark },
    fillActive: { backgroundColor: color.successOnDark },
    idRow: { flexDirection: 'row', justifyContent: 'space-between' },
    actions: { gap: space[1.5] },
    secondary: { alignSelf: 'center' },
    note: { textAlign: 'center' },
    history: { gap: space[2] },
    historyRow: {
        minHeight: 50,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: space[3],
        paddingHorizontal: space[4],
    },
    historyText: { flex: 1 },
    sheet: { alignItems: 'center', gap: space[4], paddingTop: space[2] },
    check: {
        width: 72,
        height: 72,
        borderRadius: radius.full,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: color.successSoft,
    },
    center: { textAlign: 'center' },
    done: { marginTop: space[1] },
});
