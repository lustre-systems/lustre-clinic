import { exactTime } from '../format.ts';
import type { ClinicOverview } from './ClinicCard.tsx';

const COLORS = { online: 'bg-success', unhealthy: 'bg-due', offline: 'bg-danger' };

export function CheckHistory({ checks }: { checks: ClinicOverview['recent'] }) {
    const oldestFirst = checks.toReversed();
    const failed = checks.filter((check) => check.status !== 'online').length;
    const summary = failed === 0 ? 'all online' : `${failed} not online`;

    return (
        <div className="px-6 pb-6">
            <p className="mb-2 text-muted text-xs">
                Recent checks ({checks.length}): {summary}. Checked every 5 minutes while this app is running.
            </p>
            <div aria-hidden="true" className="flex h-6 gap-0.5">
                {oldestFirst.map((check) => (
                    <span
                        key={check.checkedAt}
                        title={`${exactTime(check.checkedAt)}: ${check.status}`}
                        className={`w-1.5 rounded-full ${COLORS[check.status]}`}
                    />
                ))}
            </div>
        </div>
    );
}
