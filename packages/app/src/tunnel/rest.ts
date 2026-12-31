import { clinicWallClock } from '@lustre/shared';
import { clockToMinutes } from '../screens/day/time';

/** How long the app is out of sight before it may let go of the tunnel. */
export const REST_AFTER_MS = 30 * 60_000;

// Visits run over, and phones are picked up before the first one.
const MARGIN_MINUTES = 60;

interface OpenDay {
    weekday: number;
    opensAt: string;
    closesAt: string;
}

/** Any branch counts. A clinic that never set its hours is never taken to be closed. */
export function clinicIsOpen(schedule: readonly OpenDay[], at: Date): boolean {
    if (schedule.length === 0) return true;
    const clock = clinicWallClock(at);
    return schedule.some((day) => {
        if (day.weekday !== clock.weekday) return false;
        const opens = clockToMinutes(day.opensAt) - MARGIN_MINUTES;
        const closes = clockToMinutes(day.closesAt) + MARGIN_MINUTES;
        return clock.minutes >= opens && clock.minutes < closes;
    });
}
