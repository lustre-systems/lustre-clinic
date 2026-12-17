import { Pressable, StyleSheet, View } from 'react-native';
import { GLYPH } from '../components/domain';
import { useT } from '../i18n';
import { color, radius, size, space, Text } from '../theme';
import { daysAfterToday, shortDate } from './format';
import { useLicense } from './useLicense';

export function LicenseBanner({ onExtend }: { onExtend?: () => void }) {
    const { notice, extends: canExtend } = useLicense();
    if (!notice) return null;
    const extend = canExtend && onExtend ? onExtend : undefined;
    const date = shortDate(notice.until);
    return notice.kind === 'ending' ? (
        <EndingBanner days={daysAfterToday(notice.daysLeft)} date={date} extend={extend} />
    ) : (
        <ExpiredBanner date={date} extend={extend} />
    );
}

function EndingBanner({ days, date, extend }: { days: number; date: string; extend?: () => void }) {
    const t = useT();
    return (
        <View style={[styles.card, styles.ending]} accessibilityLiveRegion="polite" testID="license-banner">
            <GLYPH.time size={20} color={color.dueText} strokeWidth={1.8} />
            <View style={styles.words}>
                <Text variant="callout" weight="semibold" tone="dueText">
                    {days === 0
                        ? t('License ends today')
                        : days === 1
                          ? t('License ends tomorrow')
                          : t('License ends in {days} days', { days })}
                </Text>
                <Text variant="subhead" tone="dueText">
                    {extend
                        ? t('On {date}. After that the app is view-only.', { date })
                        : t('On {date}. Tell the doctor, or the app goes view-only after that.', {
                              date,
                          })}
                </Text>
            </View>
            {extend ? (
                <Pill label={t('Extend')} tone="ending" onPress={extend} testID="license-banner-extend" />
            ) : null}
        </View>
    );
}

function ExpiredBanner({ date, extend }: { date: string; extend?: () => void }) {
    const t = useT();
    return (
        <View style={[styles.card, styles.expired]} accessibilityLiveRegion="polite" testID="license-banner">
            <View style={styles.titleRow}>
                <GLYPH.lock size={18} color={color.dueOnDark} strokeWidth={1.8} />
                <Text variant="body" weight="semibold" tone="inverse" style={styles.words}>
                    {t('View-only: the license ended {date}', { date })}
                </Text>
            </View>
            <Text variant="subhead" style={styles.expiredBody}>
                {extend
                    ? t(
                          "You can open, search and export records. Booking, check-ins and payments are paused until it's extended.",
                      )
                    : t(
                          'You can open, search and export records. Booking, check-ins and payments are paused until the doctor extends it.',
                      )}
            </Text>
            {extend ? (
                <Pill
                    label={t('Extend license')}
                    tone="expired"
                    onPress={extend}
                    testID="license-banner-extend"
                />
            ) : null}
        </View>
    );
}

function Pill({
    label,
    tone,
    onPress,
    testID,
}: {
    label: string;
    tone: 'ending' | 'expired';
    onPress: () => void;
    testID: string;
}) {
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={onPress}
            hitSlop={4}
            style={({ pressed }) => [styles.pill, styles[`${tone}Pill`], pressed && styles.pressed]}
            testID={testID}
        >
            <Text variant="callout" weight="semibold" tone={tone === 'ending' ? 'inverse' : 'ink'}>
                {label}
            </Text>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    card: { marginHorizontal: size.gutter, marginTop: space[2], borderRadius: radius.lg },
    ending: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        padding: space[3],
        paddingStart: space[3.5],
        backgroundColor: color.dueSoft,
    },
    expired: { gap: space[2.5], padding: space[3.5], borderRadius: radius.xl, backgroundColor: color.ink },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: space[2.5] },
    words: { flex: 1, gap: 1 },
    expiredBody: { color: color.inkFaint },
    pill: {
        minHeight: 36,
        paddingHorizontal: space[3.5],
        borderRadius: radius.full,
        alignItems: 'center',
        justifyContent: 'center',
    },
    endingPill: { backgroundColor: color.dueText },
    expiredPill: { alignSelf: 'flex-start', backgroundColor: color.surface },
    pressed: { opacity: 0.72 },
});
