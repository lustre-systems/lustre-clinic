import { MAX_REQUIREMENT_TEMPLATE, REQUIREMENT_TOKENS } from '@lustre/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { type RouterOutput, useTRPC } from '../../api';
import {
    ActionBar,
    Callout,
    Card,
    CardDivider,
    Chip,
    SectionLabel,
    Switch,
    Textarea,
    usePendingAction,
    usePullToRefresh,
} from '../../components/ui';
import { useT } from '../../i18n';
import { useUnsaved } from '../../shell/unsaved';
import { color, space, Text } from '../../theme';
import { addDays, isoAt, todayKey } from '../day/time';
import { MessagePreview } from '../requirements/components/TellSheet';
import { listOf } from '../requirements/copy';
import { requirementMessage } from '../requirements/message';
import { PlusIcon } from './components/icons';
import { Pane } from './components/Pane';
import { ErrorState, SkeletonRows } from './components/QueryStates';
import { errorText } from './data/errors';
import { templateDraft } from './data/reminders';

type RequirementName = RouterOutput['requirement']['names'][number];

const SAMPLE_DAYS_AHEAD = 5;
const SAMPLE_MINUTES = 17 * 60;

function sampleVisit(): string {
    return isoAt(addDays(todayKey(), SAMPLE_DAYS_AHEAD), SAMPLE_MINUTES);
}

/** The clinic's own names for what a procedure needs, and the message that asks for them. */
export function RequirementsScreen({ onBack }: { onBack: () => void }) {
    const trpc = useTRPC();
    const names = useQuery(trpc.requirement.names.queryOptions());
    const settings = useQuery(trpc.settings.get.queryOptions());
    const reads = [names, settings];
    const failed = reads.find((read) => read.error !== null);

    const reload = () => {
        for (const read of reads) void read.refetch();
    };
    const pull = usePullToRefresh(
        reload,
        reads.some((read) => read.isFetching),
    );
    const message = useTemplate(settings.data);

    return (
        <Pane
            title="Requirements"
            onBack={message.saving ? () => {} : onBack}
            pull={pull}
            testID="settings-requirements"
            footer={
                message.draft.dirty ? (
                    <ActionBar
                        primaryLabel={message.saving ? 'Saving' : 'Save message'}
                        onPrimary={message.save}
                        primaryLoading={message.saving}
                        primaryDisabled={!message.draft.canSave || message.saving}
                    />
                ) : null
            }
        >
            {reads.some((read) => read.isLoading) ? <SkeletonRows count={4} trailing /> : null}
            {failed?.error ? (
                <ErrorState
                    message={errorText(failed.error)}
                    onRetry={reload}
                    retrying={reads.some((read) => read.isFetching)}
                />
            ) : null}
            {names.data ? <Names names={names.data} /> : null}
            {settings.data ? <Template message={message} clinic={settings.data.clinicName} /> : null}
        </Pane>
    );
}

type Template = ReturnType<typeof useTemplate>;

function useTemplate(settings: RouterOutput['settings']['get'] | undefined) {
    const trpc = useTRPC();
    const queryClient = useQueryClient();
    const [typed, setTyped] = useState<string | null>(null);
    const refresh = () => queryClient.invalidateQueries(trpc.settings.pathFilter());
    const update = useMutation(trpc.settings.update.mutationOptions({ onSuccess: refresh }));
    const write = usePendingAction((requirementTemplate: string) =>
        update.mutateAsync({ requirementTemplate }),
    );

    const saved = settings?.requirementTemplate;
    if (typed !== null && saved === typed.trim()) setTyped(null);
    const draft = templateDraft(typed, saved, MAX_REQUIREMENT_TEMPLATE);
    useUnsaved(draft.dirty, { busy: write.pending });

    return {
        draft,
        error: update.error,
        saving: write.pending,
        edit(next: string) {
            if (update.isError) update.reset();
            setTyped(next);
        },
        save: () => write.run(draft.text.trim()),
    };
}

function Names({ names }: { names: RequirementName[] }) {
    const t = useT();
    const trpc = useTRPC();
    const queryClient = useQueryClient();
    const refresh = async () => {
        await queryClient.invalidateQueries(trpc.requirement.pathFilter());
        await queryClient.invalidateQueries(trpc.procedure.pathFilter());
    };
    const setActive = useMutation(trpc.requirement.setNameActive.mutationOptions({ onSuccess: refresh }));
    const write = usePendingAction((input: { id: string; active: boolean }) => setActive.mutateAsync(input));

    return (
        <View style={styles.section}>
            <SectionLabel inset={false}>NAMES</SectionLabel>
            {setActive.error ? (
                <Callout tone="warning" title="Not saved">
                    {errorText(setActive.error)}
                </Callout>
            ) : null}
            {names.length === 0 ? (
                <Text variant="subhead" tone="muted">
                    {t(
                        'No names yet. Add them on a procedure, under Needed before it, or on a patient’s record.',
                    )}
                </Text>
            ) : (
                <Card>
                    {names.map((name, index) => (
                        <View key={name.id}>
                            {index > 0 ? <CardDivider /> : null}
                            <View style={styles.name}>
                                <View style={styles.nameText}>
                                    <Text variant="body" weight="medium" tone={name.active ? 'ink' : 'muted'}>
                                        {name.name}
                                    </Text>
                                    <Text variant="footnote" tone="muted">
                                        {usedFor(name, t)}
                                    </Text>
                                </View>
                                <Switch
                                    value={name.active}
                                    onValueChange={(active) => write.run({ id: name.id, active })}
                                    disabled={write.pending}
                                    accessibilityLabel={name.name}
                                    testID={`requirement-name-${index}`}
                                />
                            </View>
                        </View>
                    ))}
                </Card>
            )}
        </View>
    );
}

function usedFor(name: RequirementName, t: (copy: string, vars?: Record<string, string>) => string): string {
    if (!name.active) return t('Off: not offered any more, old records keep it');
    if (name.procedures.length === 0) return t('Added by hand');
    return t('Before {procedure}', { procedure: listOf(name.procedures) });
}

function Template({ message, clinic }: { message: Template; clinic: string }) {
    const t = useT();
    const { draft } = message;
    const over = draft.text.length > MAX_REQUIREMENT_TEMPLATE;
    const sample = requirementMessage(draft.text, {
        name: 'Hoda Samir',
        clinic,
        startsAt: sampleVisit(),
        requirements: ['Vitamin D', 'CBCT'],
    });
    const visitToken = '{{visit}}';

    return (
        <>
            <View style={styles.section}>
                <SectionLabel
                    inset={false}
                    action={
                        <Text variant="caption" weight="medium" tone={over ? 'due' : 'muted'} script="mono">
                            {`${draft.text.length} / ${MAX_REQUIREMENT_TEMPLATE}`}
                        </Text>
                    }
                >
                    MESSAGE TEMPLATE
                </SectionLabel>
                <Textarea
                    value={draft.text}
                    onChangeText={message.edit}
                    error={draft.issue ?? undefined}
                    accessibilityLabel={t('Requirements message template')}
                    testID="requirement-template"
                />
                <View style={styles.tokens}>
                    {REQUIREMENT_TOKENS.map((token) => (
                        <Chip
                            key={token}
                            variant="new"
                            label={token}
                            icon={<PlusIcon size={11} stroke={color.muted} width={2.6} />}
                            onPress={() => message.edit(`${draft.text} ${token}`)}
                            testID={`requirement-token-${token}`}
                        />
                    ))}
                </View>
                <Text variant="footnote" tone="muted">
                    {t(
                        '{token} reads “your appointment on Sun 3 Jan at 5:00 PM”, or “your next appointment” when nothing is booked.',
                        { token: visitToken },
                    )}
                </Text>
                {message.error ? (
                    <Callout tone="warning" title="Not saved">
                        {errorText(message.error)}
                    </Callout>
                ) : null}
            </View>
            <View style={styles.section}>
                <SectionLabel inset={false}>PREVIEW</SectionLabel>
                <MessagePreview message={sample} />
            </View>
        </>
    );
}

const styles = StyleSheet.create({
    section: { gap: space[2] },
    name: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        paddingHorizontal: space[4],
        paddingVertical: space[2],
        minHeight: 58,
    },
    nameText: { flex: 1, minWidth: 0, gap: space[0.5] },
    tokens: { flexDirection: 'row', flexWrap: 'wrap', gap: space[1.5] },
});
