import { resolveLabel } from '@lustre/shared';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { GLYPH, icon } from '../../../components/domain';
import { Button, Callout, Chevron, ConfirmSheet, useKeyboardHeight } from '../../../components/ui';
import { useLocale, useT } from '../../../i18n';
import { useBackHandler } from '../../../shell/useBackHandler';
import { border, color, radius, size, space, Text } from '../../../theme';
import { AnswerEditor } from '../components/AnswerEditor';
import { BasicsCard } from '../components/BasicsCard';
import { displayAnswer, fromDraft } from '../components/customFields';
import type { Patient } from '../data/types';
import type { BasicsField, PatientForm } from '../patientForm';
import type { EditableQuestion, NotesPick, OnFileChoice } from './steps';

const PhoneIcon = icon(GLYPH.handOver, { width: 1.8 });

type NotesChoice = {
    pick: NotesPick | null;
    bothFit: boolean;
    record: string;
    typed: string;
    onPick: (pick: NotesPick) => void;
};

type SelfFillReviewProps = {
    form: PatientForm;
    onChange: (patch: Partial<PatientForm>) => void;
    questions: readonly EditableQuestion[];
    skipped: ReadonlySet<string>;
    blank: BasicsField[];
    errors: Partial<Record<BasicsField, string>>;
    missing: readonly string[];
    match: Patient | null;
    lookupFailed: boolean;
    onRetryLookup: () => void;
    choice: OnFileChoice | null;
    onChoose: (choice: OnFileChoice) => void;
    notes?: NotesChoice;
    saveError?: { title: string; body: string };
    saveLabel: string;
    canSave: boolean;
    saving: boolean;
    onSave: () => void;
    onDiscard: () => void;
};

export function SelfFillReview(props: SelfFillReviewProps) {
    const { form, onChange, questions, skipped, match, choice, onChoose, saveError, saving } = props;
    const t = useT();
    const keyboard = useKeyboardHeight();
    const [discarding, setDiscarding] = useState(false);

    useBackHandler(() => {
        if (!saving) setDiscarding(true);
        return true;
    });

    const answer = (key: string, value: string) => onChange({ answers: { ...form.answers, [key]: value } });

    return (
        <View style={styles.screen}>
            <View style={styles.bar}>
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('Discard and go back')}
                    onPress={() => setDiscarding(true)}
                    disabled={saving}
                    hitSlop={10}
                    style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
                    testID="self-fill-review-back"
                >
                    <Chevron direction="back" size={9} tone="ink" />
                </Pressable>
                <Text variant="title3" accessibilityRole="header">
                    {t('Check before saving')}
                </Text>
            </View>

            <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.content}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                showsVerticalScrollIndicator={false}
            >
                <View style={styles.typed}>
                    <PhoneIcon size={18} stroke={color.accentText} />
                    <Text variant="callout" tone="accentText" style={styles.grow}>
                        {t('Typed by the patient just now. Tap any answer to fix it.')}
                    </Text>
                </View>

                {match ? (
                    <OnFile match={match} choice={choice} onChoose={onChoose} notes={props.notes} />
                ) : null}

                {!match && props.lookupFailed ? (
                    <LookupFailed
                        chosen={choice === 'new'}
                        onRetry={props.onRetryLookup}
                        onSaveNew={() => onChoose('new')}
                    />
                ) : null}

                {saveError ? (
                    <Callout tone="warning" title={saveError.title}>
                        {saveError.body}
                    </Callout>
                ) : null}

                <View style={styles.section}>
                    <Text variant="eyebrow" tone="muted" style={styles.eyebrow}>
                        {t('DETAILS')}
                    </Text>
                    <BasicsCard form={form} onChange={onChange} blank={props.blank} errors={props.errors} />
                </View>

                {questions.length > 0 ? (
                    <View style={styles.section}>
                        <Text variant="eyebrow" tone="muted" style={styles.eyebrow}>
                            {skipped.size > 0
                                ? `${t('CLINIC QUESTIONS')} · ${t('{count} SKIPPED', { count: skipped.size })}`
                                : t('CLINIC QUESTIONS')}
                        </Text>
                        <View style={styles.card}>
                            {questions.map((question, index) => (
                                <ReviewAnswer
                                    key={question.key}
                                    question={question}
                                    value={form.answers[question.key] ?? ''}
                                    skipped={skipped.has(question.key)}
                                    missing={props.missing.includes(question.key)}
                                    ruled={index < questions.length - 1}
                                    onChange={(value) => answer(question.key, value)}
                                />
                            ))}
                        </View>
                    </View>
                ) : null}
            </ScrollView>

            <View style={[styles.footer, { paddingBottom: Math.max(space[6], keyboard + space[3]) }]}>
                <Button
                    label="Discard"
                    variant="dangerText"
                    size="md"
                    onPress={() => setDiscarding(true)}
                    disabled={saving}
                    style={styles.discard}
                    testID="self-fill-discard"
                />
                <Button
                    label={saving ? 'Saving…' : props.saveLabel}
                    variant="accent"
                    onPress={props.onSave}
                    loading={saving}
                    disabled={!props.canSave}
                    style={styles.grow}
                    writes="edit"
                    testID="self-fill-save"
                />
            </View>

            <ConfirmSheet
                visible={discarding}
                title="Discard what the patient typed?"
                body="Nothing has been saved yet. Their answers will be lost."
                confirmLabel="Discard"
                cancelLabel="Keep checking"
                destructive
                onConfirm={() => {
                    setDiscarding(false);
                    props.onDiscard();
                }}
                onCancel={() => setDiscarding(false)}
                testID="self-fill-discard-confirm"
            />
        </View>
    );
}

function OnFile({
    match,
    choice,
    onChoose,
    notes,
}: {
    match: Patient;
    choice: OnFileChoice | null;
    onChoose: (choice: OnFileChoice) => void;
    notes?: NotesChoice;
}) {
    const t = useT();
    return (
        <View style={styles.onFile} testID="self-fill-on-file">
            <Text variant="callout" tone="dueText">
                {t('This phone is already on file for {name}, #{ref}.', { name: match.name, ref: match.ref })}
            </Text>
            <View style={styles.onFileActions}>
                <OnFileOption
                    label="Update that record"
                    on={choice === 'update'}
                    onPress={() => onChoose('update')}
                    testID="self-fill-update-match"
                />
                <OnFileOption
                    label="Save as new"
                    on={choice === 'new'}
                    onPress={() => onChoose('new')}
                    testID="self-fill-save-new"
                />
            </View>
            {choice === 'update' && notes ? (
                <>
                    <Text variant="callout" tone="dueText">
                        {t('That record already has notes.')}
                    </Text>
                    <NotesQuote label={t('Notes on the record')} text={notes.record} />
                    <NotesQuote label={t('New notes')} text={notes.typed} />
                    <View style={styles.onFileActions}>
                        {notes.bothFit ? (
                            <OnFileOption
                                label="Keep both"
                                on={notes.pick === 'both'}
                                onPress={() => notes.onPick('both')}
                                testID="self-fill-notes-both"
                            />
                        ) : null}
                        <OnFileOption
                            label="Keep the record's"
                            on={notes.pick === 'record'}
                            onPress={() => notes.onPick('record')}
                            testID="self-fill-notes-record"
                        />
                        <OnFileOption
                            label="Use the new notes"
                            on={notes.pick === 'typed'}
                            onPress={() => notes.onPick('typed')}
                            testID="self-fill-notes-typed"
                        />
                    </View>
                </>
            ) : null}
        </View>
    );
}

function NotesQuote({ label, text }: { label: string; text: string }) {
    return (
        <View style={styles.notesQuote}>
            <Text variant="footnote" tone="muted" weight="semibold">
                {label}
            </Text>
            <Text variant="subhead" numberOfLines={6}>
                {text}
            </Text>
        </View>
    );
}

function LookupFailed({
    chosen,
    onRetry,
    onSaveNew,
}: {
    chosen: boolean;
    onRetry: () => void;
    onSaveNew: () => void;
}) {
    const t = useT();
    return (
        <View style={styles.onFile} testID="self-fill-lookup-failed">
            <Text variant="callout" tone="dueText">
                {t('Could not check whether this phone is already on file.')}
            </Text>
            <View style={styles.onFileActions}>
                <OnFileOption
                    label="Try again"
                    on={false}
                    onPress={onRetry}
                    testID="self-fill-lookup-retry"
                />
                <OnFileOption
                    label="Save as new"
                    on={chosen}
                    onPress={onSaveNew}
                    testID="self-fill-save-new"
                />
            </View>
        </View>
    );
}

function OnFileOption({
    label,
    on,
    onPress,
    testID,
}: {
    label: string;
    on: boolean;
    onPress: () => void;
    testID: string;
}) {
    const t = useT();
    return (
        <Pressable
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            onPress={onPress}
            hitSlop={8}
            style={({ pressed }) => [styles.option, on && styles.optionOn, pressed && styles.pressed]}
            testID={testID}
        >
            <Text variant="callout" weight={on ? 'semibold' : 'medium'} tone="dueText">
                {t(label)}
            </Text>
        </Pressable>
    );
}

function ReviewAnswer({
    question,
    value,
    skipped,
    missing,
    ruled,
    onChange,
}: {
    question: EditableQuestion;
    value: string;
    skipped: boolean;
    missing: boolean;
    ruled: boolean;
    onChange: (value: string) => void;
}) {
    const t = useT();
    const locale = useLocale();
    const [open, setOpen] = useState(false);
    const shown = displayAnswer(question, fromDraft(question, value));

    if (open) {
        return (
            <View style={[styles.answer, ruled && styles.ruled]}>
                <AnswerEditor question={question} value={value} onChange={onChange} missing={missing} />
                <Button label="Done" variant="text" size="md" onPress={() => setOpen(false)} />
            </View>
        );
    }

    return (
        <Pressable
            accessibilityRole="button"
            accessibilityHint={t('Tap to change')}
            onPress={() => setOpen(true)}
            style={({ pressed }) => [styles.answer, ruled && styles.ruled, pressed && styles.pressed]}
            testID={`self-fill-answer-${question.key}`}
        >
            <Text variant="subhead" tone={missing ? 'due' : 'muted'}>
                {question.required ? `${resolveLabel(question, locale)} *` : resolveLabel(question, locale)}
            </Text>
            {skipped || shown === null ? (
                <Text variant="body" weight="semibold" tone="dueText">
                    {t('Skipped')}
                </Text>
            ) : (
                <Text variant="body" weight="medium">
                    {question.kind === 'boolean' ? t(shown) : shown}
                </Text>
            )}
        </Pressable>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: color.canvas },
    pressed: { opacity: 0.6 },
    grow: { flex: 1 },

    bar: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        paddingHorizontal: space[4],
        paddingTop: space[2],
        paddingBottom: space[3],
    },
    iconButton: {
        width: 34,
        height: 34,
        borderRadius: radius.full,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: color.surface,
        borderWidth: border.hair,
        borderColor: color.line,
    },

    scroll: { flex: 1 },
    content: {
        paddingHorizontal: size.gutter,
        paddingTop: space[1],
        paddingBottom: space[6],
        gap: space[3.5],
    },

    typed: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: space[2.5],
        backgroundColor: color.accentSoft,
        borderRadius: radius.lg,
        paddingVertical: space[3],
        paddingHorizontal: space[3.5],
    },

    onFile: {
        gap: space[2.5],
        backgroundColor: color.dueSoft,
        borderRadius: radius.lg,
        paddingVertical: space[3],
        paddingHorizontal: space[3.5],
    },
    onFileActions: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
    notesQuote: {
        gap: space[1],
        padding: space[3],
        borderRadius: radius.md,
        backgroundColor: color.surface2,
    },
    option: {
        minHeight: 36,
        justifyContent: 'center',
        paddingHorizontal: space[3],
        borderRadius: radius.full,
        borderWidth: border.hair,
        borderColor: color.transparent,
    },
    optionOn: { borderColor: color.dueText, backgroundColor: color.surface },

    section: { gap: space[2] },
    eyebrow: { paddingHorizontal: space[1] },
    card: { backgroundColor: color.surface, borderRadius: radius.xl, paddingHorizontal: space[4] },
    answer: { paddingVertical: space[2.5], gap: space[0.5], minHeight: size.row },
    ruled: { borderBottomWidth: border.hair, borderBottomColor: color.hair },

    footer: {
        flexDirection: 'row',
        gap: space[3],
        paddingHorizontal: size.gutter,
        paddingTop: space[3.5],
        borderTopWidth: border.hair,
        borderTopColor: color.line,
        backgroundColor: color.surface,
    },
    discard: { width: 110 },
});
