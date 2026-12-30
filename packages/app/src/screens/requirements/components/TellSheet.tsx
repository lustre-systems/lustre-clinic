import { FontAwesome } from '@expo/vector-icons';
import type { ToldVia } from '@lustre/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useCredential } from '../../../api';
import { Button, Callout, Card, CardDivider, Sheet } from '../../../components/ui';
import { useT } from '../../../i18n';
import { color, radius, space, Text } from '../../../theme';
import { openWhatsApp } from '../../../whatsapp';
import { api, type FollowUp, useLocalQuery } from '../../day/data';
import { describeError } from '../../day/errors';
import { forWhat } from '../copy';
import { requirementMessage, whatsAppUrl } from '../message';
import { useRequirementWrites } from '../useRequirementWrites';
import { CheckBox } from './CheckBox';

export type TellSheetProps = {
    visible: boolean;
    group: FollowUp;
    onClose: () => void;
    onTold: (ids: string[]) => void;
};

/** What the patient has not been told yet, and the message that tells them. The app never sends it. */
export function TellSheet({ visible, group, onClose, onTold }: TellSheetProps) {
    const t = useT();
    const pending = group.items.filter((item) => item.status === 'pending');
    const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
    const [notOpened, setNotOpened] = useState(false);
    const settings = useLocalQuery('settings', api.settings, { enabled: visible });
    const writes = useRequirementWrites();
    const { credential } = useCredential();

    const chosen = pending.filter((item) => !skipped.has(item.id));
    const none = chosen.length === 0;
    const ids = chosen.map((item) => item.id);
    const message = requirementMessage(settings.data?.requirementTemplate, {
        name: group.patient.name,
        clinic: settings.data?.clinicName ?? '',
        startsAt: group.visit?.startsAt ?? null,
        requirements: chosen.map((item) => item.name),
    });

    function toggle(id: string) {
        const next = new Set(skipped);
        if (!next.delete(id)) next.add(id);
        setSkipped(next);
    }

    function markTold(via: ToldVia) {
        writes.mutate(() => api.markRequirementsTold(ids, via), { onSuccess: () => onTold(ids) });
    }

    async function send() {
        setNotOpened(false);
        const url = whatsAppUrl(group.patient.phone, message);
        try {
            await openWhatsApp(url, group.whatsappApp);
        } catch {
            setNotOpened(true);
            return;
        }
        markTold('whatsapp');
    }

    const who = credential?.label;
    return (
        <Sheet
            visible={visible}
            onClose={onClose}
            dismissable={!writes.pending}
            title={t('Tell {name}', { name: group.patient.name })}
            subtitle={forWhat(group)}
            testID="tell-sheet"
            footer={
                <>
                    <Button
                        label="Open WhatsApp"
                        writes="edit"
                        variant="whatsapp"
                        block
                        icon={<FontAwesome name="whatsapp" size={19} color={color.inverse} />}
                        disabled={none || settings.status !== 'success'}
                        loading={writes.pending}
                        onPress={() => void send()}
                        testID="tell-whatsapp"
                    />
                    <Button
                        label="Told in person or by phone"
                        writes="edit"
                        variant="text"
                        block
                        disabled={none || writes.pending}
                        onPress={() => markTold('in_person')}
                        testID="tell-in-person"
                    />
                </>
            }
        >
            <Card>
                {pending.map((item, index) => (
                    <View key={item.id}>
                        {index > 0 ? <CardDivider /> : null}
                        <CheckBox
                            label={item.name}
                            checked={!skipped.has(item.id)}
                            disabled={writes.pending}
                            onPress={() => toggle(item.id)}
                            testID={`tell-item-${index}`}
                        />
                    </View>
                ))}
            </Card>
            {none ? null : <MessagePreview message={message} />}
            {notOpened ? (
                <Callout tone="warning" title="WhatsApp did not open">
                    Nothing was marked. Try again, or tell them in person or by phone.
                </Callout>
            ) : null}
            {writes.error ? (
                <Callout tone="warning" title={describeError(writes.error).title}>
                    {describeError(writes.error).body ?? ''}
                </Callout>
            ) : null}
            <Text variant="footnote" tone="muted">
                {who
                    ? t('Opening WhatsApp marks these as requested today, by {who}.', { who })
                    : t('Opening WhatsApp marks these as requested today.')}
            </Text>
        </Sheet>
    );
}

export function MessagePreview({ message }: { message: string }) {
    const t = useT();
    return (
        <View style={styles.preview}>
            <View style={styles.channel}>
                <FontAwesome name="whatsapp" size={16} color={color.inverse} />
                <Text variant="eyebrow" tone="inverse">
                    {t('WHATSAPP')}
                </Text>
            </View>
            <View style={styles.bubble}>
                <Text variant="callout" testID="requirement-message">
                    {message}
                </Text>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    preview: { gap: space[2], padding: space[3], borderRadius: radius.xl2, backgroundColor: color.wa },
    channel: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
    bubble: { padding: space[3], borderRadius: radius.lg, backgroundColor: color.surface },
});
