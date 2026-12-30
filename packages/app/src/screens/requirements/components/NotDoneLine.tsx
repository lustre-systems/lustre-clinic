import { StyleSheet, View } from 'react-native';
import { useT } from '../../../i18n';
import { color, space, Text } from '../../../theme';
import { RequirementIcon } from '../../day/components/icons';
import type { Requirement } from '../../day/data';
import { listOf, openOf } from '../copy';

/** The warning on the dark card of the day. */
export function NotDoneLine({ requirements }: { requirements: readonly Requirement[] | undefined }) {
    const t = useT();
    const names = openOf(requirements).map((row) => row.name);
    if (names.length === 0) return null;
    return (
        <View style={styles.line} testID="not-done">
            <RequirementIcon size={15} stroke={color.dueOnDark} />
            <Text variant="callout" weight="semibold" tone="dueOnDark" numberOfLines={2} style={styles.text}>
                {t('Not done: {names}', { names: listOf(names) })}
            </Text>
        </View>
    );
}

const styles = StyleSheet.create({
    line: { flexDirection: 'row', alignItems: 'center', gap: space[1.5], marginTop: space[2] },
    text: { flex: 1 },
});
