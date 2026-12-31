import type { FocusEvent, TextInput } from 'react-native';

// Android clamps this to the length of the text.
const END_OF_TEXT = 1_000_000;

// Android's `selectTextOnFocus` selects again on the first layout after focus,
// which can land after the first digit is typed, so the next digit replaces it.
// A controlled `selection` has the same fault. This selects once and lets go.
export function selectAllOnFocus(event: FocusEvent) {
    const input = event.currentTarget as unknown as TextInput;
    requestAnimationFrame(() => {
        input.setSelection(0, END_OF_TEXT);
    });
}
