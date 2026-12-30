import { describe, expect, test } from 'bun:test';
import { applyRotation, keepAcrossDensity } from './withLargeScreenRotation';

const ACTIVITY = `package com.lustre.clinic

import android.os.Build
import android.os.Bundle

class MainActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    setTheme(R.style.AppTheme);
    super.onCreate(null)
  }

  override fun getMainComponentName(): String = "main"
}
`;

describe('applyRotation', () => {
    const kotlin = applyRotation(ACTIVITY);

    test('sets the orientation at launch and again when the device folds', () => {
        expect(kotlin).toContain('super.onCreate(null)\n    allowRotation(resources.configuration)\n  }');
        expect(kotlin).toContain('super.onConfigurationChanged(newConfig)\n    allowRotation(newConfig)');
    });

    test('lifts the portrait pin from 600dp and keeps it on phones', () => {
        expect(kotlin).toContain(
            'if (config.smallestScreenWidthDp >= 600) ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED',
        );
        expect(kotlin).toContain('else ActivityInfo.SCREEN_ORIENTATION_PORTRAIT');
    });

    test('imports what it uses, once', () => {
        expect(kotlin.match(/import android\.content\.pm\.ActivityInfo/g)).toHaveLength(1);
        expect(kotlin.match(/import android\.content\.res\.Configuration/g)).toHaveLength(1);
    });

    test('changes nothing on a second prebuild', () => {
        expect(applyRotation(kotlin)).toBe(kotlin);
    });

    test('fails the prebuild when the template moves, rather than shipping without it', () => {
        expect(() => applyRotation('package a\n\nclass MainActivity\n')).toThrow('update the plugin');
    });
});

describe('keepAcrossDensity', () => {
    const manifest = (changes: string) => ({
        manifest: {
            application: [
                {
                    $: { 'android:name': '.MainApplication' },
                    activity: [
                        {
                            $: { 'android:name': '.MainActivity', 'android:configChanges': changes },
                            'intent-filter': [
                                {
                                    action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
                                    category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }],
                                },
                            ],
                        },
                    ],
                },
            ],
        },
    });
    const changesOf = (value: ReturnType<typeof manifest>) =>
        value.manifest.application[0]?.activity[0]?.$['android:configChanges'];

    test('adds density beside what the template lists, once', () => {
        const once = keepAcrossDensity(manifest('orientation|screenSize'));
        expect(changesOf(once)).toBe('orientation|screenSize|density');
        expect(changesOf(keepAcrossDensity(once))).toBe('orientation|screenSize|density');
    });
});
