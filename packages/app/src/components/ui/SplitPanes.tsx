import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { size } from '../../theme';
import { DetailCard } from './DetailCard';
import { EmptyState } from './EmptyState';
import { usePanes } from './usePanes';

export type SplitPanesProps = {
    list: ReactNode;
    emptyTitle: string;
    emptyBody?: string;
    emptyIcon?: ReactNode;
    /** Something short is open, so the empty card must not show from behind it. */
    covered?: boolean;
};

/**
 * The list, and what the pane beside it says while nothing is open. Pages
 * (`PushView beside`) and `SidePanel` are siblings that lay themselves over the
 * list or next to it, so a foldable opening or closing only changes styles and
 * nothing in either pane remounts.
 */
export function SplitPanes({ list, emptyTitle, emptyBody, emptyIcon, covered = false }: SplitPanesProps) {
    const panes = usePanes();
    return (
        <View style={styles.root}>
            <View style={panes.wide ? [styles.list, { width: panes.list }] : styles.root}>{list}</View>
            {panes.wide && !covered ? (
                <DetailCard testID="pane-empty">
                    <View style={[styles.empty, panes.bar === 'side' && styles.aboveTabs]}>
                        <EmptyState title={emptyTitle} body={emptyBody} icon={emptyIcon} />
                    </View>
                </DetailCard>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1 },
    list: { flex: 1 },
    empty: { flex: 1, justifyContent: 'center', paddingHorizontal: size.gutter },
    aboveTabs: { paddingBottom: '45%' },
});
