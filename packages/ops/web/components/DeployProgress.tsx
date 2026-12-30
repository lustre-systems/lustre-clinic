import type { DeployRun } from '../deployPlanQuery.ts';
import { ago, exactTime } from '../format.ts';
import { releaseName } from './deployKinds.ts';
import { Badge, Section, type Tone } from './ui.tsx';

const STATUS: Record<DeployRun['status'], { label: string; tone: Tone }> = {
    running: { label: 'Running', tone: 'due' },
    succeeded: { label: 'Done', tone: 'success' },
    failed: { label: 'Failed', tone: 'danger' },
    interrupted: { label: 'Stopped before it finished', tone: 'danger' },
};

export function DeployProgress({ run }: { run: DeployRun }) {
    const { label, tone } = STATUS[run.status];
    return (
        <Section title={`Last deploy: ${run.version}`} aside={<Badge tone={tone}>{label}</Badge>}>
            <p role="status" className="px-5 pt-5 text-muted" title={exactTime(run.startedAt)}>
                {releaseName(run.release)}, started {ago(run.startedAt)}.
                {run.status === 'running' && ' It keeps going if you close this page.'}
            </p>
            <details open={run.status !== 'succeeded'} className="p-5">
                <summary>Log</summary>
                {/* Reversed, so the box stays scrolled to the newest line. */}
                <div className="mt-3 flex max-h-96 flex-col-reverse overflow-auto rounded-2xl bg-surface2 p-4">
                    <pre className="whitespace-pre-wrap break-words font-mono text-xs">
                        {run.log || 'Nothing yet'}
                    </pre>
                </div>
            </details>
        </Section>
    );
}
