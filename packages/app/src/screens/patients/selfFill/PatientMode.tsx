import { type Locale, resolveLabel } from '@lustre/shared';
import { useState } from 'react';
import {
    Keyboard,
    Modal,
    Pressable,
    ScrollView,
    StyleSheet,
    TextInput,
    type TextInputProps,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GLYPH, icon } from '../../../components/domain';
import { latinDigits } from '../../../components/domain/patientDraft';
import { Button, ProgressBar, useKeyboardHeight } from '../../../components/ui';
import { LocaleScope, useLocale, useT } from '../../../i18n';
import { border, color, font, radius, size, space, Text, type } from '../../../theme';
import { NO, YES } from '../components/customFields';
import { ageDigits, FEMALE, MALE, type PatientForm } from '../patientForm';
import { HoldToReview } from './HoldToReview';
import {
    type ActiveStep,
    activeIndexOf,
    answerAt,
    progressOf,
    type Step,
    stepKey,
    timeLeftCopy,
    withValue,
} from './steps';

const CheckIcon = icon(GLYPH.check, { width: 2.2 });

function activeAt(steps: readonly Step[], index: number): ActiveStep {
    const step = steps[index];
    return { key: step ? stepKey(step) : '', index };
}

type PatientModeProps = {
    steps: readonly Step[];
    start: PatientForm;
    clinicName: string | undefined;
    onReview: (form: PatientForm) => void;
};

export function PatientMode({ steps, start, clinicName, onReview }: PatientModeProps) {
    const desk = useLocale();
    const insets = useSafeAreaInsets();
    const [locale, setLocale] = useState<Locale>('ar');
    const [form, setForm] = useState(start);
    const [active, setActive] = useState<ActiveStep>(() => activeAt(steps, 0));
    const [done, setDone] = useState(steps.length === 0);

    const index = activeIndexOf(steps, active);
    const step = steps[index];
    const last = index >= steps.length - 1;

    function next() {
        Keyboard.dismiss();
        if (last) setDone(true);
        else setActive(activeAt(steps, index + 1));
    }

    function back() {
        Keyboard.dismiss();
        if (index > 0) setActive(activeAt(steps, index - 1));
    }

    function changeAnswer() {
        setActive(activeAt(steps, steps.length - 1));
        setDone(false);
    }

    return (
        <Modal visible animationType="slide" onRequestClose={() => undefined} testID="self-fill-patient">
            <LocaleScope locale={locale}>
                <View
                    style={[
                        styles.screen,
                        { paddingTop: insets.top + space[5], paddingBottom: insets.bottom },
                    ]}
                >
                    <TopBar
                        clinicName={clinicName}
                        locale={locale}
                        onLocale={setLocale}
                        hold={
                            done ? null : (
                                <LocaleScope locale={desk} fill={false}>
                                    <HoldToReview
                                        compact
                                        onDone={() => onReview(form)}
                                        testID="self-fill-exit"
                                    />
                                </LocaleScope>
                            )
                        }
                    />

                    {done || step === undefined ? (
                        <Done
                            desk={desk}
                            canGoBack={steps.length > 0}
                            onChangeAnswer={changeAnswer}
                            onReview={() => onReview(form)}
                        />
                    ) : (
                        <Question
                            key={stepKey(step)}
                            step={step}
                            index={index}
                            total={steps.length}
                            value={answerAt(form, step)}
                            onChange={(value) => setForm((current) => withValue(current, step, value))}
                            onNext={next}
                            onBack={index > 0 ? back : undefined}
                            last={last}
                        />
                    )}
                </View>
            </LocaleScope>
        </Modal>
    );
}

function TopBar({
    clinicName,
    locale,
    onLocale,
    hold,
}: {
    clinicName: string | undefined;
    locale: Locale;
    onLocale: (locale: Locale) => void;
    hold: React.ReactNode;
}) {
    const t = useT();
    const other: Locale = locale === 'ar' ? 'en' : 'ar';
    return (
        <View style={styles.top}>
            <Text variant="body" weight="semibold" numberOfLines={1} style={styles.clinic}>
                {clinicName ?? ''}
            </Text>
            <View style={styles.topActions}>
                {hold}
                <Pressable
                    accessibilityRole="button"
                    onPress={() => onLocale(other)}
                    hitSlop={6}
                    style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
                    testID="self-fill-language"
                >
                    <Text variant="callout" weight="medium">
                        {other === 'en' ? t('English') : 'العربية'}
                    </Text>
                </Pressable>
            </View>
        </View>
    );
}

type QuestionProps = {
    step: Step;
    index: number;
    total: number;
    value: string;
    onChange: (value: string) => void;
    onNext: () => void;
    onBack?: () => void;
    last: boolean;
};

function Question({ step, index, total, value, onChange, onNext, onBack, last }: QuestionProps) {
    const t = useT();
    const locale = useLocale();
    const keyboard = useKeyboardHeight();
    const { title, hint } = promptOf(step, locale, t);

    return (
        <View style={styles.body}>
            <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.content}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
            >
                <View style={styles.progress}>
                    <View style={styles.progressText}>
                        <Text variant="callout" tone="muted">
                            {t('Question {current} of {total}', { current: index + 1, total })}
                        </Text>
                        <Text variant="callout" tone="muted">
                            {t(timeLeftCopy(index, total))}
                        </Text>
                    </View>
                    <ProgressBar value={progressOf(index, total)} height={6} />
                </View>

                <View style={styles.prompt}>
                    <Text variant="title" accessibilityRole="header" style={styles.title}>
                        {title}
                    </Text>
                    {hint ? (
                        <Text variant="headline" weight="regular" tone="ink2" style={styles.hint}>
                            {hint}
                        </Text>
                    ) : null}
                </View>

                <Answer step={step} label={title} value={value} onChange={onChange} onSubmit={onNext} />
            </ScrollView>

            <View style={[styles.footer, { paddingBottom: Math.max(space[7], keyboard + space[3]) }]}>
                <View style={styles.buttons}>
                    <Button
                        label={last ? 'Done' : 'Next'}
                        variant="accent"
                        onPress={onNext}
                        pressLockMs={250}
                        style={styles.next}
                        testID="self-fill-next"
                    />
                    <Button
                        label="Back"
                        variant="primary"
                        onPress={onBack}
                        disabled={onBack === undefined}
                        pressLockMs={250}
                        style={styles.back}
                        testID="self-fill-back"
                    />
                </View>
                {keyboard === 0 ? (
                    <Text variant="callout" tone="muted" style={styles.skipNote}>
                        {t('You can skip any question and tell the doctor directly.')}
                    </Text>
                ) : null}
            </View>
        </View>
    );
}

function promptOf(
    step: Step,
    locale: Locale,
    t: (copy: string) => string,
): { title: string; hint: string | null } {
    if (step.kind === 'question') return { title: resolveLabel(step.question, locale), hint: null };
    switch (step.field) {
        case 'name':
            return { title: t('What is your full name?'), hint: null };
        case 'phone':
            return {
                title: t('What is your phone number?'),
                hint: t('The clinic uses it to remind you of your visits.'),
            };
        case 'age':
            return { title: t('How old are you?'), hint: null };
        case 'gender':
            return { title: t('Female or male?'), hint: null };
    }
}

type Choice = { value: string; label: string; translate: boolean };

function choicesOf(step: Step): Choice[] | null {
    if (step.kind === 'basic') {
        if (step.field !== 'gender') return null;
        return [
            { value: FEMALE, label: 'Female', translate: true },
            { value: MALE, label: 'Male', translate: true },
        ];
    }
    switch (step.question.kind) {
        case 'boolean':
            return [
                { value: YES, label: 'Yes', translate: true },
                { value: NO, label: 'No', translate: true },
                { value: '', label: 'Not sure', translate: true },
            ];
        case 'select':
            return (step.question.options ?? []).map((option) => ({
                value: option,
                label: option,
                translate: false,
            }));
        default:
            return null;
    }
}

function Answer({
    step,
    label,
    value,
    onChange,
    onSubmit,
}: {
    step: Step;
    label: string;
    value: string;
    onChange: (value: string) => void;
    onSubmit: () => void;
}) {
    const t = useT();
    const choices = choicesOf(step);

    if (choices) {
        return (
            <View style={styles.choices} accessibilityRole="radiogroup">
                {choices.map((choice) => {
                    const unsure = choice.value === '';
                    const selected = !unsure && choice.value === value;
                    return (
                        <Pressable
                            key={`${choice.value}:${choice.label}`}
                            accessibilityRole="radio"
                            accessibilityState={{ selected }}
                            onPress={() => {
                                onChange(choice.value);
                                if (unsure) onSubmit();
                            }}
                            style={({ pressed }) => [
                                styles.choice,
                                selected && styles.choiceOn,
                                pressed && styles.pressed,
                            ]}
                            testID={`self-fill-choice-${choice.value || 'unsure'}`}
                        >
                            <Text
                                variant="title3"
                                weight={selected ? 'semibold' : 'medium'}
                                tone={selected ? 'accentText' : 'ink'}
                                style={styles.choiceLabel}
                            >
                                {choice.translate ? t(choice.label) : choice.label}
                            </Text>
                            {selected ? <CheckIcon size={22} stroke={color.accentText} /> : null}
                        </Pressable>
                    );
                })}
            </View>
        );
    }

    return <Typed step={step} label={label} value={value} onChange={onChange} onSubmit={onSubmit} />;
}

type TypedKind = 'name' | 'phone' | 'age' | 'text' | 'number';

const TYPED: Record<TypedKind, Pick<TextInputProps, 'keyboardType' | 'autoComplete' | 'autoCapitalize'>> = {
    name: { keyboardType: 'default', autoComplete: 'name', autoCapitalize: 'words' },
    phone: { keyboardType: 'phone-pad', autoComplete: 'tel', autoCapitalize: 'none' },
    age: { keyboardType: 'number-pad', autoComplete: 'off', autoCapitalize: 'none' },
    text: { keyboardType: 'default', autoComplete: 'off', autoCapitalize: 'sentences' },
    number: { keyboardType: 'decimal-pad', autoComplete: 'off', autoCapitalize: 'none' },
};

function typedKindOf(step: Step): TypedKind {
    if (step.kind === 'question') return step.question.kind === 'number' ? 'number' : 'text';
    return step.field === 'gender' ? 'text' : step.field;
}

function typedValue(kind: TypedKind, text: string): string {
    if (kind === 'age') return ageDigits(text);
    return kind === 'phone' || kind === 'number' ? latinDigits(text) : text;
}

function Typed({
    step,
    label,
    value,
    onChange,
    onSubmit,
}: {
    step: Step;
    label: string;
    value: string;
    onChange: (value: string) => void;
    onSubmit: () => void;
}) {
    const locale = useLocale();
    const kind = typedKindOf(step);
    const multiline = kind === 'text';
    const digits = kind === 'phone' || kind === 'age' || kind === 'number';

    return (
        <TextInput
            {...TYPED[kind]}
            accessibilityLabel={label}
            value={value}
            onChangeText={(text) => onChange(typedValue(kind, text))}
            autoFocus
            multiline={multiline}
            returnKeyType={multiline ? 'default' : 'next'}
            onSubmitEditing={multiline ? undefined : onSubmit}
            submitBehavior={multiline ? 'newline' : 'blurAndSubmit'}
            style={[
                styles.input,
                multiline && styles.multiline,
                { fontFamily: locale === 'ar' ? font.arabic.regular : font.sans.regular },
                digits && styles.digits,
            ]}
            testID="self-fill-input"
        />
    );
}

function Done({
    desk,
    canGoBack,
    onChangeAnswer,
    onReview,
}: {
    desk: Locale;
    canGoBack: boolean;
    onChangeAnswer: () => void;
    onReview: () => void;
}) {
    const t = useT();
    return (
        <View style={styles.body}>
            <View style={styles.thanks}>
                <View style={styles.tick}>
                    <CheckIcon size={44} stroke={color.success} />
                </View>
                <Text variant="display" accessibilityRole="header" style={styles.thanksTitle}>
                    {t('Thank you')}
                </Text>
                <Text variant="title3" weight="regular" tone="ink2" style={styles.thanksBody}>
                    {t('Please give the phone back to the desk.')}
                </Text>
                {canGoBack ? (
                    <Button
                        label="Go back to change an answer"
                        variant="text"
                        size="md"
                        onPress={onChangeAnswer}
                        style={styles.changeAnswer}
                        testID="self-fill-change"
                    />
                ) : null}
            </View>

            <LocaleScope locale={desk} fill={false}>
                <ForTheDesk onReview={onReview} />
            </LocaleScope>
        </View>
    );
}

function ForTheDesk({ onReview }: { onReview: () => void }) {
    const t = useT();
    return (
        <View style={styles.desk}>
            <Text variant="eyebrow" tone="muted" style={styles.deskLabel}>
                {t('FOR THE DESK')}
            </Text>
            <HoldToReview onDone={onReview} testID="self-fill-review" />
        </View>
    );
}

const styles = StyleSheet.create({
    screen: {
        flex: 1,
        backgroundColor: color.surface,
        paddingHorizontal: space[6],
    },
    pressed: { opacity: 0.6 },

    top: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: space[3],
        minHeight: size.row,
        direction: 'ltr',
    },
    clinic: { flexShrink: 1 },
    topActions: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
    pill: {
        height: 36,
        paddingHorizontal: space[3.5],
        borderRadius: radius.full,
        borderWidth: border.hair,
        borderColor: color.outline,
        backgroundColor: color.surface,
        justifyContent: 'center',
    },

    body: { flex: 1 },
    scroll: { flex: 1 },
    content: { paddingTop: space[7], gap: space[7] },

    progress: { gap: space[2.5] },
    progressText: { flexDirection: 'row', justifyContent: 'space-between', gap: space[3] },

    prompt: { gap: space[2] },
    title: { lineHeight: type.title.lineHeight + space[2.5], letterSpacing: 0 },
    hint: { fontSize: type.headline.fontSize + 2, lineHeight: space[7] },

    choices: { gap: space[3] },
    choice: {
        minHeight: 60,
        borderRadius: radius.xl,
        borderWidth: border.thick,
        borderColor: color.line,
        backgroundColor: color.surface,
        paddingHorizontal: space[5],
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: space[3],
    },
    choiceOn: { borderWidth: 2, borderColor: color.accent, backgroundColor: color.accentSoft },
    choiceLabel: { flexShrink: 1, fontSize: type.title3.fontSize - 2, lineHeight: space[7] + 2 },

    input: {
        minHeight: 56,
        borderRadius: radius.lg,
        borderWidth: border.thick,
        borderColor: color.accent,
        paddingHorizontal: space[4],
        paddingVertical: space[3],
        fontSize: type.title3.fontSize - 2,
        color: color.ink,
        textAlign: 'auto',
    },
    multiline: { minHeight: 120, textAlignVertical: 'top' },
    digits: { fontFamily: font.mono.regular, writingDirection: 'ltr' },

    footer: { paddingTop: space[3.5], gap: space[3.5] },
    buttons: { flexDirection: 'row', gap: space[3] },
    next: { flex: 1 },
    back: { width: 120 },
    skipNote: { textAlign: 'center', lineHeight: space[5] + 2 },

    thanks: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[4.5] },
    tick: {
        width: 88,
        height: 88,
        borderRadius: radius.full,
        backgroundColor: color.successSoft,
        alignItems: 'center',
        justifyContent: 'center',
    },
    thanksTitle: { lineHeight: type.display.lineHeight + space[3], letterSpacing: 0 },
    changeAnswer: { alignSelf: 'center' },
    thanksBody: { textAlign: 'center', maxWidth: 300, lineHeight: space[8] },

    desk: {
        gap: space[2.5],
        paddingTop: space[5],
        paddingBottom: space[7],
        borderTopWidth: border.hair,
        borderTopColor: color.hair,
    },
    deskLabel: { textAlign: 'center' },
});
