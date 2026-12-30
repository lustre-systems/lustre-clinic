import type { Tooth } from '@lustre/shared';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, type Segment, SegmentedControl, Sheet } from '../../../components/ui';
import { useT } from '../../../i18n';
import { color, radius, size, space, Text } from '../../../theme';
import { CHART_HEIGHT, CHART_WIDTH } from '../toothChart';
import type { ToothSet } from '../toothCrowns';
import { ToothChart } from './ToothChart';

const SHEET_RATIO = 0.86;
const AROUND_CHART = 240;
const SMALLEST_CHART = 230;
// On a tablet the sheet is narrower than the window.
const LARGEST_CHART = 480;

const SETS: readonly Segment<ToothSet>[] = [
    { value: 'adult', label: 'Adult' },
    { value: 'baby', label: 'Baby' },
];

export type ToothSheetProps = {
    visible: boolean;
    onClose: () => void;
    onPick: (tooth: Tooth | null) => void;
    required?: string;
};

export function ToothSheet({ visible, onClose, onPick, required }: ToothSheetProps) {
    const t = useT();
    const chartWidth = useChartWidth();
    const [set, setSet] = useState<ToothSet>('adult');
    const [picked, setPicked] = useState<Tooth | null>(null);
    const [wasVisible, setWasVisible] = useState(visible);

    if (visible !== wasVisible) {
        setWasVisible(visible);
        if (visible) {
            setSet('adult');
            setPicked(null);
        }
    }

    const aim = useCallback(
        (tooth: Tooth) => {
            if (visible) setPicked(tooth);
        },
        [visible],
    );

    function changeSet(next: ToothSet) {
        if (next === set) return;
        setSet(next);
        setPicked(null);
    }

    function pick(tooth: Tooth | null) {
        if (!visible) return;
        onPick(tooth);
    }

    return (
        <Sheet visible={visible} onClose={onClose} maxHeightRatio={SHEET_RATIO} testID="tooth-sheet">
            <View style={styles.header}>
                <Text variant="title3" style={styles.title}>
                    {t('Which tooth?')}
                </Text>
                <View style={styles.sets}>
                    <SegmentedControl segments={SETS} value={set} onChange={changeSet} />
                </View>
            </View>

            {required ? (
                <Text variant="subhead" tone="muted">
                    {t('{procedure} is done to a tooth. Pick the one it is for.', { procedure: required })}
                </Text>
            ) : null}

            <View style={styles.chart}>
                <ToothChart set={set} picked={picked} onAim={aim} width={chartWidth} />
            </View>

            <View style={styles.actions}>
                <Button
                    label={picked ? t('Continue with {tooth}', { tooth: picked }) : 'Pick a tooth'}
                    block
                    disabled={!picked}
                    onPress={() => pick(picked)}
                    testID="tooth-confirm"
                />
                {required ? null : (
                    <Pressable
                        accessibilityRole="button"
                        onPress={() => pick(null)}
                        style={({ pressed }) => [styles.skip, pressed && styles.pressed]}
                    >
                        <Text variant="callout" weight="medium" tone="ink2">
                            {t('No tooth assigned')}
                        </Text>
                    </Pressable>
                )}
            </View>
        </Sheet>
    );
}

// Sliding on the chart never scrolls the sheet, so the chart shrinks until everything fits on a short phone.
function useChartWidth(): number {
    const window = useWindowDimensions();
    const insets = useSafeAreaInsets();
    // The bottom inset counts twice: the sheet keeps it out of its height, then pads its content by it.
    const heightLeft = window.height * SHEET_RATIO - insets.bottom * 2 - AROUND_CHART;
    const widthForHeight = heightLeft * (CHART_WIDTH / CHART_HEIGHT);
    const fitting = Math.min(window.width, widthForHeight, LARGEST_CHART);
    return Math.max(fitting, SMALLEST_CHART);
}

const styles = StyleSheet.create({
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: space[3],
        paddingTop: space[1],
    },
    title: { flexShrink: 1 },
    sets: { width: 160 },
    chart: { marginHorizontal: -size.gutter },
    actions: { gap: space[1] },
    skip: {
        minHeight: size.row,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radius.md,
    },
    pressed: { backgroundColor: color.surface2 },
});
