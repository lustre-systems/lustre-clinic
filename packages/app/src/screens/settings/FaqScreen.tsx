import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useDeviceBackend } from '../../api';
import {
    Card,
    CardDivider,
    Chevron,
    EmptyState,
    SearchField,
    SectionLabel,
    SegmentedControl,
} from '../../components/ui';
import { useT } from '../../i18n';
import { useRole } from '../../shell/useRole';
import { color, shadow, space, Text } from '../../theme';
import { Pane } from './components/Pane';
import { Pill } from './components/Pill';
import {
    FAQ,
    FAQ_TOPICS,
    type FaqEntry,
    type FaqFilter,
    phoneFilter,
    searchFaq,
    visibleTo,
} from './data/faq';

export type FaqScreenProps = {
    onBack: () => void;
    focus?: string | null;
    backLabel?: string;
};

export function FaqScreen({ onBack, focus = null, backLabel }: FaqScreenProps) {
    const t = useT();
    const { role, granted } = useRole();
    const solo = useDeviceBackend().backend === 'local';
    const focused = FAQ.find((entry) => entry.id === focus) ?? null;
    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState<FaqFilter>(() => {
        const start = phoneFilter(role, solo || granted === 'admin');
        return focused && !visibleTo(start, focused) ? 'all' : start;
    });
    const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(focused ? [focused.id] : []));
    const topics = focused
        ? [...FAQ_TOPICS].sort(
              (a, b) => Number(b.topic === focused.topic) - Number(a.topic === focused.topic),
          )
        : FAQ_TOPICS;

    const searching = query.trim().length > 0;
    const results = searching ? searchFaq(FAQ, query, t) : [];

    function toggle(id: string) {
        setOpen((current) => {
            const next = new Set(current);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    }

    return (
        <Pane
            title="FAQ"
            subtitle="Answers for the doctor and the desk"
            onBack={onBack}
            backLabel={backLabel}
            testID="settings-faq-pane"
        >
            <SearchField
                value={query}
                onChangeText={setQuery}
                placeholder="Search questions"
                testID="faq-search"
            />

            {searching ? (
                results.length > 0 ? (
                    <FaqCard entries={results} isOpen={() => true} />
                ) : (
                    <EmptyState
                        weight="panel"
                        title="No answer for that yet"
                        body="Try another word. If it is a problem with the app, use Report a problem in settings."
                    />
                )
            ) : (
                <>
                    <SegmentedControl<FaqFilter>
                        segments={[
                            { value: 'all', label: 'All' },
                            { value: 'doctor', label: 'Doctor' },
                            { value: 'secretary', label: 'Secretary' },
                        ]}
                        value={filter}
                        onChange={setFilter}
                        accessibilityLabel="Show questions for"
                        size="sm"
                        testID="faq-filter"
                    />

                    {topics.map(({ topic, title }) => {
                        const entries = FAQ.filter(
                            (entry) => entry.topic === topic && visibleTo(filter, entry),
                        );
                        const highlighted = entries.find((entry) => entry === focused);
                        const rest = entries.filter((entry) => entry !== highlighted);
                        return entries.length > 0 ? (
                            <View key={topic} style={styles.group}>
                                <SectionLabel inset={false}>{title}</SectionLabel>
                                {highlighted ? (
                                    <Card style={styles.highlight}>
                                        <FaqRow
                                            entry={highlighted}
                                            open={open.has(highlighted.id)}
                                            onToggle={() => toggle(highlighted.id)}
                                            isNew
                                        />
                                    </Card>
                                ) : null}
                                {rest.length > 0 ? (
                                    <FaqCard entries={rest} isOpen={(id) => open.has(id)} onToggle={toggle} />
                                ) : null}
                            </View>
                        ) : null;
                    })}
                </>
            )}
        </Pane>
    );
}

function FaqCard({
    entries,
    isOpen,
    onToggle,
}: {
    entries: readonly FaqEntry[];
    isOpen: (id: string) => boolean;
    onToggle?: (id: string) => void;
}) {
    return (
        <Card>
            {entries.map((entry, index) => (
                <View key={entry.id}>
                    {index > 0 ? <CardDivider /> : null}
                    <FaqRow
                        entry={entry}
                        open={isOpen(entry.id)}
                        onToggle={onToggle ? () => onToggle(entry.id) : undefined}
                    />
                </View>
            ))}
        </Card>
    );
}

function FaqRow({
    entry,
    open,
    onToggle,
    isNew = false,
}: {
    entry: FaqEntry;
    open: boolean;
    onToggle?: () => void;
    isNew?: boolean;
}) {
    const t = useT();
    return (
        <Pressable
            accessibilityRole={onToggle ? 'button' : undefined}
            accessibilityState={onToggle ? { expanded: open } : undefined}
            disabled={!onToggle}
            onPress={onToggle}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            testID={`faq-${entry.id}`}
        >
            <View style={styles.head}>
                <Text variant="body" weight="semibold" style={styles.question}>
                    {t(entry.question)}
                </Text>
                {isNew ? <Pill tone="accent">NEW</Pill> : null}
                {onToggle ? <Chevron direction={open ? 'up' : 'down'} tone="muted" /> : null}
            </View>
            {open ? (
                <Text variant="subhead" tone="muted">
                    {t(entry.answer)}
                </Text>
            ) : null}
        </Pressable>
    );
}

const styles = StyleSheet.create({
    group: { gap: space[2] },
    row: { gap: space[2], paddingHorizontal: space[3.5], paddingVertical: space[3] },
    pressed: { opacity: 0.6 },
    head: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
    question: { flex: 1 },
    highlight: { borderWidth: 2, borderColor: color.accent, boxShadow: shadow.card },
});
