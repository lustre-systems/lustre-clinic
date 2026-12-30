import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { size, space } from '../../theme';
import { useDetailCard } from './DetailCard';
import { Sheet, type SheetProps, TitleBlock } from './Sheet';
import { usePanes } from './usePanes';

export type SidePanelProps = SheetProps & {
    /** Takes the title's place in the card, where there is room for more than a name. */
    heading?: ReactNode;
    /** The card ends under its content instead of running down to the edge. */
    hug?: boolean;
};

/**
 * A `Sheet` on a phone and the card beside the list on a wide screen. The sheet
 * stays mounted in both, so folding or unfolding swaps one for the other
 * without calling `onClose`.
 */
export function SidePanel({ heading, hug, ...sheet }: SidePanelProps) {
    const { wide } = usePanes();
    return (
        <>
            <Sheet {...sheet} visible={sheet.visible && !wide} replaced={wide} />
            {sheet.visible && wide ? <Panel {...sheet} heading={heading} hug={hug} /> : null}
        </>
    );
}

function Panel({
    title,
    subtitle,
    onTitlePress,
    titleAccessibilityLabel,
    heading,
    hug = false,
    children,
    footer,
    testID,
}: SidePanelProps) {
    const card = useDetailCard();
    return (
        <View
            style={[card, hug && styles.hug]}
            pointerEvents="box-none"
            testID={testID ? `${testID}-panel` : undefined}
        >
            {heading ? (
                <View style={styles.heading}>{heading}</View>
            ) : title ? (
                <View style={styles.title}>
                    <TitleBlock
                        title={title}
                        subtitle={subtitle}
                        onPress={onTitlePress}
                        accessibilityLabel={titleAccessibilityLabel}
                    />
                </View>
            ) : null}
            <ScrollView
                style={hug ? styles.shrink : styles.scroll}
                contentContainerStyle={styles.content}
                keyboardShouldPersistTaps="handled"
            >
                {children}
            </ScrollView>
            {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
    );
}

const styles = StyleSheet.create({
    hug: { bottom: undefined, maxHeight: '100%' },
    title: { paddingTop: space[3] },
    heading: { paddingHorizontal: size.gutter, paddingTop: space[5], paddingBottom: space[4] },
    scroll: { flex: 1 },
    shrink: { flexGrow: 0, flexShrink: 1 },
    content: { paddingHorizontal: size.gutter, paddingBottom: space[4], gap: space[4] },
    footer: {
        paddingHorizontal: size.gutter,
        paddingTop: space[2],
        paddingBottom: space[4.5],
        gap: space[2],
    },
});
