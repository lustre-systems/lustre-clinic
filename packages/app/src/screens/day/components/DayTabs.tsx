import { StyleSheet, View } from 'react-native';
import { SegmentedControl } from '../../../components/ui';
import { useT } from '../../../i18n';
import { color, size, space } from '../../../theme';
import { type FollowUpQuery, useFollowUp } from '../../requirements/useFollowUp';
import { api, type PendingReminder, type QueryResult, useLocalQuery } from '../data';
import { relativeDayLabel } from '../time';
import { ChatIcon, ClockIcon } from './icons';

export type DayTab = 'day' | 'reminders';

export interface ReminderLists {
    visits: QueryResult<PendingReminder[]>;
    followUp: FollowUpQuery;
    /** Messages still to send, on both lists. */
    count: number;
    empty: boolean;
}

export function useReminderLists(): ReminderLists {
    const visits = useLocalQuery('reminders', api.pendingReminders);
    const followUp = useFollowUp();
    const count = (visits.data?.length ?? 0) + followUp.toTell.length;
    return { visits, followUp, count, empty: count === 0 && followUp.waiting.length === 0 };
}

export type DayTabsProps = {
    tab: DayTab;
    onChange: (tab: DayTab) => void;
    dateKey: string;
    appointments: number;
    reminders: ReminderLists;
};

/** The day or the reminders. With nothing to follow up there is only the day. */
export function DayTabs({ tab, onChange, dateKey, appointments, reminders }: DayTabsProps) {
    const t = useT();
    if (reminders.empty && tab === 'day') return null;
    return (
        <View style={styles.tabs}>
            <SegmentedControl<DayTab>
                accessibilityLabel="Day or reminders"
                value={tab}
                onChange={onChange}
                segments={[
                    {
                        value: 'day',
                        label: `${relativeDayLabel(dateKey)} · ${appointments}`,
                        icon: (selected) => (
                            <ClockIcon size={15} stroke={selected ? color.ink : color.ink2} />
                        ),
                    },
                    {
                        value: 'reminders',
                        label: `${t('Reminders')} · ${reminders.count}`,
                        icon: (selected) => <ChatIcon size={15} stroke={selected ? color.ink : color.ink2} />,
                    },
                ]}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    tabs: { paddingHorizontal: size.gutter, paddingBottom: space[3] },
});
