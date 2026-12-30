import { useState } from 'react';
import { FEATURE_FLAGS } from './featureFlags.ts';
import { Switch } from './Switch.tsx';
import { Badge } from './ui.tsx';

/** Only the interface: nothing is saved or sent to the clinic yet. */
export function FeatureFlags({ clinicId }: { clinicId: string }) {
    const [enabled, setEnabled] = useState<Record<string, boolean>>({});

    function change(key: string, on: boolean) {
        setEnabled({ ...enabled, [key]: on });
    }

    return (
        <section aria-label={`Features of ${clinicId}`} className="border-line border-t px-6 py-5">
            <div className="mb-4 flex flex-wrap items-center gap-3">
                <h3 className="font-medium">Features</h3>
                <Badge>Not connected yet</Badge>
            </div>
            <div className="space-y-4">
                {FEATURE_FLAGS.map(({ key, name, note }) => (
                    <Switch
                        key={key}
                        label={name}
                        note={note}
                        on={enabled[key] ?? false}
                        onChange={(on) => change(key, on)}
                    />
                ))}
            </div>
        </section>
    );
}
