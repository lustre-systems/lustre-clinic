// biome-ignore lint/style/noRestrictedImports: the timer that plays the demo
import { useEffect, useState } from 'react';
import { STEP_MS } from '../../data/whatsNew';

/** Until the tap lands. The hand's own motion fits inside it. */
export const BEFORE_TAP_MS = 2800;
const AFTER_TAP_MS = STEP_MS - BEFORE_TAP_MS;

export type DemoBeat = {
    step: number;
    /** The step's tap has landed, and what it does is on screen. */
    tapped: boolean;
};

/** Plays the steps one after the other, then starts again. */
export function useDemoBeat(stepCount: number): DemoBeat {
    const [beat, setBeat] = useState(0);
    const tapped = beat % 2 === 1;

    useEffect(() => {
        const next = (beat + 1) % (stepCount * 2);
        const timer = setTimeout(() => setBeat(next), tapped ? AFTER_TAP_MS : BEFORE_TAP_MS);
        return () => clearTimeout(timer);
    }, [beat, tapped, stepCount]);

    return { step: Math.floor(beat / 2), tapped };
}
