import { describe, expect, test } from 'bun:test';
import { measureTextByAdvance } from './withStableTextWidth';

const APP_THEME = { $: { name: 'AppTheme', parent: 'Theme.AppCompat.DayNight.NoActionBar' }, item: [] };

describe('measureTextByAdvance', () => {
    const styles = measureTextByAdvance({ resources: { style: [structuredClone(APP_THEME)] } });
    const named = (name: string) =>
        styles.resources.style?.filter((style: { $: { name: string } }) => style.$.name === name);

    test('turns off measuring by ink in a style of its own', () => {
        expect(named('LustreTextView')).toHaveLength(1);
        expect(named('LustreTextView')?.[0]?.item).toEqual([
            { $: { name: 'android:useBoundsForWidth' }, _: 'false' },
        ]);
    });

    test('makes it the style of every text in the app theme', () => {
        expect(named('AppTheme')?.[0]?.item).toEqual([
            { $: { name: 'android:textViewStyle' }, _: '@style/LustreTextView' },
        ]);
    });

    test('changes nothing on a second prebuild', () => {
        const before = JSON.stringify(styles);
        expect(JSON.stringify(measureTextByAdvance(styles))).toBe(before);
    });
});
