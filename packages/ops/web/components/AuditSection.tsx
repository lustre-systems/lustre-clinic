import { useQuery } from '@tanstack/react-query';
import type { VulnerablePackage } from '../../server/dependencies/audit.ts';
import { trpc } from '../trpc.ts';
import { Badge, Collapsed, ErrorNote, ExternalLink, Note, type Tone } from './ui.tsx';

const TONES: Record<VulnerablePackage['severity'], Tone> = {
    critical: 'danger',
    high: 'danger',
    moderate: 'due',
    low: 'neutral',
    info: 'neutral',
};

function VulnerableRow({ vulnerable }: { vulnerable: VulnerablePackage }) {
    const { name, severity, advisories } = vulnerable;
    const count = advisories.length === 1 ? '1 advisory' : `${advisories.length} advisories`;
    return (
        <li>
            <details>
                <summary className="cursor-pointer px-4 py-3">
                    <span className="mr-2 font-medium">{name}</span>
                    <Badge tone={TONES[severity]}>{severity}</Badge>
                    <span className="ml-2 text-muted text-xs">{count}</span>
                </summary>
                <ul className="space-y-1 px-4 pb-4 pl-8">
                    {advisories.map((advisory) => (
                        <li key={advisory.url}>
                            <ExternalLink href={advisory.url}>{advisory.title}</ExternalLink>{' '}
                            <span className="text-muted text-xs">{advisory.severity}</span>
                        </li>
                    ))}
                </ul>
            </details>
        </li>
    );
}

export function AuditSection() {
    const audit = useQuery(trpc.dependencies.audit.queryOptions(undefined, { staleTime: 10 * 60_000 }));

    const title = audit.data ? `Known vulnerabilities (${audit.data.length})` : 'Known vulnerabilities';

    return (
        <Collapsed title={title}>
            {audit.isPending && <Note>Running bun audit…</Note>}
            {audit.error && <ErrorNote message={audit.error.message} />}
            {audit.data?.length === 0 && <Note>None found.</Note>}
            <ul className="divide-y divide-line">
                {audit.data?.map((vulnerable) => (
                    <VulnerableRow key={vulnerable.name} vulnerable={vulnerable} />
                ))}
            </ul>
        </Collapsed>
    );
}
