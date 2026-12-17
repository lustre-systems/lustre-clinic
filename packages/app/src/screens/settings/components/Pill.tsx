import { StyleSheet, View } from 'react-native';
import { useT } from '../../../i18n';
import { color, radius, space, Text, type TextTone } from '../../../theme';

export type PillTone = 'accent' | 'soft' | 'muted';

const FILL: Record<PillTone, string> = {
    accent: color.accent,
    soft: color.accentSoft,
    muted: color.surface2,
};

const TEXT: Record<PillTone, TextTone> = {
    accent: 'inverse',
    soft: 'accentText',
    muted: 'ink2',
};

export function Pill({ children, tone }: { children: string; tone: PillTone }) {
    const t = useT();
    return (
        <View style={[styles.pill, { backgroundColor: FILL[tone] }]}>
            <Text variant="tag" weight="semibold" tone={TEXT[tone]}>
                {t(children)}
            </Text>
        </View>
    );
}

const styles = StyleSheet.create({
    pill: {
        alignSelf: 'flex-start',
        paddingHorizontal: space[2],
        paddingVertical: space[0.5],
        borderRadius: radius.full,
    },
});
