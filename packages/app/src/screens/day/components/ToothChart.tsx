import type { Tooth } from '@lustre/shared';
import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Defs, Ellipse, G, Path, RadialGradient, Stop, Text as SvgText } from 'react-native-svg';
import { useIsRTL, useT } from '../../../i18n';
import { color, font, size, Text, toothColor } from '../../../theme';
import { CHART_HEIGHT, CHART_TEETH, CHART_WIDTH, type ChartTooth, nearestTooth } from '../toothChart';
import type { Spot, ToothSet } from '../toothCrowns';
import { quadrantName, toothKindName } from '../toothNames';

const VIEW_BOX = `0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`;
const TARGET = 32;
const WORD_HEIGHT = 20;
const HINT_WIDTH = 160;

// Where the words sit, and how much room the arches leave between them.
const INSIDE: Record<ToothSet, { upperY: number; lowerY: number; width: number }> = {
    adult: { upperY: 99, lowerY: 377, width: 230 },
    baby: { upperY: 121, lowerY: 355, width: 165 },
};

const PORCELAIN = {
    fill: 'url(#enamel)',
    edge: toothColor.edge,
    groove: toothColor.groove,
    shine: 1,
};

const PICKED = {
    fill: 'url(#picked)',
    edge: color.accentText,
    groove: toothColor.pickedGroove,
    shine: 0.25,
};

export type ToothChartProps = {
    set: ToothSet;
    picked: Tooth | null;
    onAim: (tooth: Tooth) => void;
    width: number;
};

export function ToothChart({ set, picked, onAim, width }: ToothChartProps) {
    const t = useT();
    const teeth = CHART_TEETH[set];
    const pickedTooth = teeth.find((tooth) => tooth.code === picked);
    const scale = width / CHART_WIDTH;
    const height = CHART_HEIGHT * scale;
    const inside = INSIDE[set];

    const aim = useMemo(() => {
        function aimAt(point: { x: number; y: number }) {
            const tooth = nearestTooth(teeth, point.x / scale, point.y / scale);
            if (tooth) onAim(tooth);
        }
        // No minimum distance, so it claims the touch before the sheet can scroll or be dragged.
        return Gesture.Pan().minDistance(0).maxPointers(1).runOnJS(true).onBegin(aimAt).onUpdate(aimAt);
    }, [teeth, scale, onAim]);

    return (
        <View style={styles.frame}>
            <SideNames />
            <GestureDetector gesture={aim}>
                <View collapsable={false} style={[styles.chart, { width, height }]} testID="tooth-chart">
                    <PorcelainTeeth set={set} width={width} height={height} />

                    <Svg width={width} height={height} viewBox={VIEW_BOX} style={styles.layer}>
                        <ToothGradients />
                        {pickedTooth ? <Crown tooth={pickedTooth} picked /> : null}
                        {teeth.map((tooth) => (
                            <ToothNumber key={tooth.code} tooth={tooth} picked={tooth.code === picked} />
                        ))}
                    </Svg>

                    <JawWord label={t('Upper')} middle={inside.upperY * scale} />
                    <JawWord label={t('Lower')} middle={inside.lowerY * scale} />

                    {teeth.map((tooth) => (
                        <ToothTarget
                            key={tooth.code}
                            tooth={tooth}
                            scale={scale}
                            picked={tooth.code === picked}
                            onAim={onAim}
                        />
                    ))}

                    <PickedName picked={picked} width={inside.width * scale} />
                </View>
            </GestureDetector>
        </View>
    );
}

function SideNames() {
    const t = useT();
    return (
        <View pointerEvents="none" style={styles.sides}>
            <Text variant="subhead" weight="medium" tone="ink2">
                {t('Right')}
            </Text>
            <Text variant="subhead" weight="medium" tone="ink2">
                {t('Left')}
            </Text>
        </View>
    );
}

function ToothGradients() {
    return (
        <Defs>
            <RadialGradient id="enamel" cx="50%" cy="45%" r="62%">
                <Stop offset="0" stopColor={color.surface} />
                <Stop offset="0.62" stopColor={toothColor.enamel} />
                <Stop offset="1" stopColor={toothColor.enamelRim} />
            </RadialGradient>
            <RadialGradient id="picked" cx="50%" cy="45%" r="62%">
                <Stop offset="0" stopColor={toothColor.pickedLight} />
                <Stop offset="0.6" stopColor={color.accent} />
                <Stop offset="1" stopColor={color.accentText} />
            </RadialGradient>
            <RadialGradient id="cusp">
                <Stop offset="0" stopColor={color.surface} stopOpacity={0.95} />
                <Stop offset="0.5" stopColor={color.surface} stopOpacity={0.55} />
                <Stop offset="1" stopColor={color.surface} stopOpacity={0} />
            </RadialGradient>
            <RadialGradient id="pit">
                <Stop offset="0" stopColor={toothColor.pit} stopOpacity={0.34} />
                <Stop offset="1" stopColor={toothColor.pit} stopOpacity={0} />
            </RadialGradient>
        </Defs>
    );
}

// Kept apart from the pick, so sliding never redraws the whole mouth.
const PorcelainTeeth = memo(function PorcelainTeeth({
    set,
    width,
    height,
}: {
    set: ToothSet;
    width: number;
    height: number;
}) {
    return (
        <Svg width={width} height={height} viewBox={VIEW_BOX}>
            <ToothGradients />
            {CHART_TEETH[set].map((tooth) => (
                <Crown key={tooth.code} tooth={tooth} />
            ))}
        </Svg>
    );
});

function Crown({ tooth, picked = false }: { tooth: ChartTooth; picked?: boolean }) {
    const paint = picked ? PICKED : PORCELAIN;
    const transform = picked ? `${tooth.transform} scale(1.12)` : tooth.transform;

    return (
        <G transform={transform}>
            <Path
                d={tooth.outline}
                transform="translate(0 1.6)"
                fill={toothColor.shade}
                fillOpacity={0.38}
                stroke={toothColor.shade}
                strokeOpacity={0.2}
                strokeWidth={3}
            />
            <Path d={tooth.outline} fill={paint.fill} stroke={paint.edge} strokeWidth={0.9} />
            <Spots spots={tooth.pits} fill="url(#pit)" opacity={1} />
            <Spots spots={tooth.cusps} fill="url(#cusp)" opacity={paint.shine} />
            <Path
                d={tooth.grooves}
                fill="none"
                stroke={paint.groove}
                strokeWidth={1.1}
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </G>
    );
}

function Spots({ spots, fill, opacity }: { spots: readonly Spot[]; fill: string; opacity: number }) {
    return spots.map((spot) => (
        <Ellipse
            key={`${spot.x} ${spot.y}`}
            cx={spot.x}
            cy={spot.y}
            rx={spot.rx}
            ry={spot.ry}
            fill={fill}
            opacity={opacity}
        />
    ));
}

const ToothNumber = memo(function ToothNumber({ tooth, picked }: { tooth: ChartTooth; picked: boolean }) {
    return (
        <SvgText
            x={tooth.numberX}
            y={tooth.numberY}
            textAnchor="middle"
            fontSize={12}
            fontFamily={picked ? font.sans.bold : font.sans.medium}
            fill={picked ? color.accentText : toothColor.number}
        >
            {tooth.mark}
        </SvgText>
    );
});

const ToothTarget = memo(function ToothTarget({
    tooth,
    scale,
    picked,
    onAim,
}: {
    tooth: ChartTooth;
    scale: number;
    picked: boolean;
    onAim: (tooth: Tooth) => void;
}) {
    const t = useT();
    const place = t(quadrantName(tooth.code));
    const kind = t(toothKindName(tooth.code));
    const start = tooth.x * scale - TARGET / 2;
    const top = tooth.y * scale - TARGET / 2;

    return (
        <View
            accessible
            accessibilityRole="button"
            accessibilityLabel={t('{code}, {place} {kind}', { code: tooth.code, place, kind })}
            accessibilityState={{ selected: picked }}
            accessibilityActions={[{ name: 'activate' }]}
            onAccessibilityAction={() => onAim(tooth.code)}
            style={[styles.target, { start, top }]}
        />
    );
});

function JawWord({ label, middle }: { label: string; middle: number }) {
    return (
        <View pointerEvents="none" style={[styles.word, { top: middle - WORD_HEIGHT / 2 }]}>
            <Text variant="callout" weight="medium" style={styles.wordText}>
                {label}
            </Text>
        </View>
    );
}

function PickedName({ picked, width }: { picked: Tooth | null; width: number }) {
    const t = useT();
    const isRTL = useIsRTL();

    if (!picked) {
        return (
            <View pointerEvents="none" style={styles.middle}>
                <Text variant="title3" style={styles.centered}>
                    {t('Tap a tooth')}
                </Text>
                <Text
                    variant="callout"
                    tone="ink2"
                    textBreakStrategy="balanced"
                    style={[styles.centered, { width: Math.min(width, HINT_WIDTH) }]}
                >
                    {t('or slide across them to find the right one')}
                </Text>
            </View>
        );
    }

    const place = t(quadrantName(picked));
    const kind = t(toothKindName(picked));

    return (
        <View pointerEvents="none" accessibilityLiveRegion="polite" style={styles.middle}>
            <Text variant="display" weight="semibold" style={styles.code} testID="tooth-picked">
                {picked}
            </Text>
            <Text variant="callout" tone="ink2" style={[styles.centered, { maxWidth: width }]}>
                {isRTL ? kind : place}
            </Text>
            <Text variant="callout" tone="ink2" style={[styles.centered, { maxWidth: width }]}>
                {isRTL ? place : kind}
            </Text>
        </View>
    );
}

const styles = StyleSheet.create({
    // The patient's right stays on the screen's left in Arabic too.
    frame: { direction: 'ltr' },
    chart: { alignSelf: 'center' },
    layer: { position: 'absolute', top: 0, start: 0 },
    sides: {
        position: 'absolute',
        top: 4,
        start: size.gutter,
        end: size.gutter,
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    word: { position: 'absolute', start: 0, end: 0, height: WORD_HEIGHT, alignItems: 'center' },
    wordText: { color: toothColor.number },
    target: { position: 'absolute', width: TARGET, height: TARGET },
    middle: {
        position: 'absolute',
        top: 0,
        bottom: 0,
        start: 0,
        end: 0,
        alignItems: 'center',
        justifyContent: 'center',
    },
    code: { fontSize: 44, lineHeight: 50 },
    centered: { textAlign: 'center' },
});
