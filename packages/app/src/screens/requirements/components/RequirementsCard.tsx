import { Pressable, StyleSheet, View } from 'react-native';
import { Callout, Chevron, usePanes } from '../../../components/ui';
import { useT } from '../../../i18n';
import { color, radius, size, space, Text } from '../../../theme';
import { RequirementIcon } from '../../day/components/icons';
import { api, type Requirement } from '../../day/data';
import { describeError } from '../../day/errors';
import { openOf } from '../copy';
import type { useRequirementWrites } from '../useRequirementWrites';
import { RequirementRow } from './RequirementRow';

export type RequirementsCardProps = {
    requirements: readonly Requirement[] | undefined;
    writes: ReturnType<typeof useRequirementWrites>;
    /** Something else on the card is being saved. */
    busy?: boolean;
    onChanged: () => void;
    onOpen: () => void;
};

/** What this visit needs first, with a button for each one that is not done. */
export function RequirementsCard({
    requirements = [],
    writes,
    busy = false,
    onChanged,
    onOpen,
}: RequirementsCardProps) {
    const t = useT();
    const { bar } = usePanes();
    if (requirements.length === 0) return null;

    const open = openOf(requirements);
    const waiting = open.length > 0;
    const count = waiting
        ? t('{open} of {total} not done', { open: open.length, total: requirements.length })
        : t('All done');

    function markDone(requirement: Requirement) {
        writes.mutate(() => api.markRequirementsDone([requirement.id]), { onSuccess: onChanged });
    }

    return (
        <>
            <View
                style={[styles.card, waiting ? styles.waiting : styles.allDone]}
                testID="appointment-requirements"
            >
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${t('Requirements')}, ${count}`}
                    onPress={onOpen}
                    style={({ pressed }) => [styles.head, pressed && styles.pressed]}
                    testID="appointment-requirements-open"
                >
                    <RequirementIcon size={18} stroke={waiting ? color.due : color.success} />
                    <Text variant="callout" weight="semibold" style={styles.title}>
                        {t('Requirements')}
                    </Text>
                    <Text variant="footnote" weight="semibold" tone={waiting ? 'dueText' : 'successText'}>
                        {count}
                    </Text>
                    <Chevron />
                </Pressable>
                {waiting ? (
                    <View style={styles.rows}>
                        {open.map((requirement) => (
                            <RequirementRow
                                key={requirement.id}
                                requirement={requirement}
                                stacked={bar === 'side'}
                                writing={writes.pending || busy}
                                onDone={() => markDone(requirement)}
                            />
                        ))}
                    </View>
                ) : null}
            </View>
            {writes.error ? (
                <Callout tone="warning" title={describeError(writes.error).title}>
                    {describeError(writes.error).body ?? ''}
                </Callout>
            ) : null}
        </>
    );
}

const styles = StyleSheet.create({
    card: { paddingHorizontal: space[3.5], borderRadius: radius.lg },
    waiting: { paddingBottom: space[3], backgroundColor: color.dueSoft },
    allDone: { backgroundColor: color.successSoft },
    head: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: size.row },
    title: { flex: 1 },
    rows: { gap: space[2] },
    pressed: { opacity: 0.6 },
});
