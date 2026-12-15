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
import { space, Text } from '../../theme';
import { Pane } from './components/Pane';
import { FAQ, FAQ_TOPICS, type FaqEntry, type FaqFilter, searchFaq, visibleTo } from './data/faq';

export type FaqScreenProps = {
    onBack: () => void;
};

export function FaqScreen({ onBack }: FaqScreenProps) {
    const t = useT();
    const { role, granted } = useRole();
    const solo = useDeviceBackend().backend === 'local';
    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState<FaqFilter>(solo || granted === 'admin' ? 'all' : role);
    const [open, setOpen] = useState<ReadonlySet<string>>(new Set());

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

                    {FAQ_TOPICS.map(({ topic, title }) => {
                        const entries = FAQ.filter(
                            (entry) => entry.topic === topic && visibleTo(filter, entry),
                        );
                        return entries.length > 0 ? (
                            <View key={topic} style={styles.group}>
                                <SectionLabel inset={false}>{title}</SectionLabel>
                                <FaqCard entries={entries} isOpen={(id) => open.has(id)} onToggle={toggle} />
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

function FaqRow({ entry, open, onToggle }: { entry: FaqEntry; open: boolean; onToggle?: () => void }) {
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
});
