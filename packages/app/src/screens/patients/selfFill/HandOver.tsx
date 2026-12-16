import { Pressable, StyleSheet, View } from 'react-native';
import { GLYPH, icon } from '../../../components/domain';
import { Button, Chevron, Sheet } from '../../../components/ui';
import { useT } from '../../../i18n';
import { color, radius, space, Text } from '../../../theme';

const PhoneIcon = icon(GLYPH.handOver, { width: 1.8 });

export function SelfFillRow({
    onPress,
    sub,
    disabled = false,
}: {
    onPress: () => void;
    sub?: string;
    disabled?: boolean;
}) {
    const t = useT();
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled }}
            onPress={onPress}
            disabled={disabled}
            style={({ pressed }) => [styles.row, disabled && styles.disabled, pressed && styles.pressed]}
            testID="self-fill-start"
        >
            <PhoneIcon size={22} stroke={color.accentText} />
            <View style={styles.rowText}>
                <Text variant="body" weight="semibold" tone="accentText">
                    {t('Let the patient fill this in')}
                </Text>
                {sub ? (
                    <Text variant="subhead" tone="accentText">
                        {t(sub)}
                    </Text>
                ) : null}
            </View>
            <Chevron direction="forward" size={8} tone="accent" />
        </Pressable>
    );
}

export function HandOverSheet({
    visible,
    onHandOver,
    onClose,
}: {
    visible: boolean;
    onHandOver: () => void;
    onClose: () => void;
}) {
    return (
        <Sheet
            visible={visible}
            onClose={onClose}
            title="Hand the phone to the patient"
            subtitle="It opens in Arabic. Nothing is saved until you check it."
            scrollBody={false}
            testID="self-fill-handover"
            footer={
                <View style={styles.actions}>
                    <Button
                        label="Hand over"
                        variant="accent"
                        onPress={onHandOver}
                        block
                        testID="self-fill-handover-go"
                    />
                    <Button label="Not now" variant="text" size="md" onPress={onClose} block />
                </View>
            }
        />
    );
}

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        paddingVertical: space[3.5],
        paddingHorizontal: space[4],
        backgroundColor: color.accentSoft,
        borderRadius: radius.lg,
    },
    rowText: { flex: 1, gap: space[0.5] },
    pressed: { opacity: 0.6 },
    disabled: { opacity: 0.55 },
    actions: { gap: space[1.5] },
});
