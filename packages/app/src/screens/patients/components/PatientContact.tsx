import type { WhatsAppApp } from '@lustre/shared';
import { useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { Sheet } from '../../../components/ui';
import { useT } from '../../../i18n';
import { border, color, radius, size, space, Text } from '../../../theme';
import { openChosenWhatsApp } from '../../../whatsapp';
import { CallIcon, WhatsAppIcon } from './icons';

export type PatientContactProps = {
    patient: { name: string; phone: string };
    onFailed: (message: string) => void;
};

const WHATSAPP_CHOICES: readonly { app: WhatsAppApp; label: string }[] = [
    { app: 'regular', label: 'WhatsApp' },
    { app: 'business', label: 'WhatsApp Business' },
];

export function PatientContact({ patient, onFailed }: PatientContactProps) {
    const t = useT();
    const [choosing, setChoosing] = useState(false);
    const chosen = useRef<WhatsAppApp | null>(null);

    const open = (url: string, failure: string) => {
        void Linking.openURL(url).catch(() => onFailed(failure));
    };

    const message = (app: WhatsAppApp) => {
        if (!openChosenWhatsApp(whatsAppUrl(patient.phone), app)) {
            onFailed("That WhatsApp didn't open. Try the other one.");
        }
    };

    return (
        <>
            <View style={styles.actions}>
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('WhatsApp {name}', { name: patient.name })}
                    onPress={() => setChoosing(true)}
                    style={({ pressed }) => [styles.action, styles.whatsApp, pressed && styles.pressed]}
                >
                    <WhatsAppIcon size={18} stroke={color.inverse} />
                </Pressable>

                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('Call {name}', { name: patient.name })}
                    onPress={() => open(`tel:${patient.phone}`, 'The dialler could not be opened.')}
                    style={({ pressed }) => [styles.action, styles.call, pressed && styles.pressed]}
                >
                    <CallIcon size={17} stroke={color.ink} />
                </Pressable>
            </View>

            <Sheet
                visible={choosing}
                onClose={() => setChoosing(false)}
                onClosed={() => {
                    if (chosen.current) message(chosen.current);
                    chosen.current = null;
                }}
                title="Open WhatsApp in"
            >
                <View style={styles.choices}>
                    {WHATSAPP_CHOICES.map(({ app, label }) => (
                        <Pressable
                            key={app}
                            accessibilityRole="menuitem"
                            onPress={() => {
                                chosen.current = app;
                                setChoosing(false);
                            }}
                            style={({ pressed }) => [styles.choice, pressed && styles.pressed]}
                        >
                            <Text variant="body">{t(label)}</Text>
                        </Pressable>
                    ))}
                </View>
            </Sheet>
        </>
    );
}

function whatsAppUrl(phone: string): string {
    return `https://wa.me/${phone.replace(/\D/g, '')}`;
}

const styles = StyleSheet.create({
    actions: { flexDirection: 'row', gap: space[2], paddingTop: space[0.5] },
    action: {
        width: 40,
        height: 40,
        borderRadius: radius.full,
        alignItems: 'center',
        justifyContent: 'center',
    },
    whatsApp: { backgroundColor: color.wa },
    call: { borderWidth: border.thick, borderColor: color.outline },
    pressed: { opacity: 0.6 },
    choices: { alignSelf: 'stretch' },
    choice: {
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: size.row,
        paddingVertical: space[2],
    },
});
