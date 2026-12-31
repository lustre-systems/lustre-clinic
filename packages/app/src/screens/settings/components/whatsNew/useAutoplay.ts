// biome-ignore lint/style/noRestrictedImports: the timer that turns the page while a video is recorded
import { useEffect, useRef } from 'react';

/** Calls `onNext` once the slide has had its time. Does nothing without a time. */
export function useAutoplay(slideId: string | undefined, playMs: number | null, onNext: () => void) {
    const latest = useRef(onNext);
    latest.current = onNext;

    useEffect(() => {
        if (slideId === undefined || playMs === null) return;
        const timer = setTimeout(() => latest.current(), playMs);
        return () => clearTimeout(timer);
    }, [slideId, playMs]);
}
