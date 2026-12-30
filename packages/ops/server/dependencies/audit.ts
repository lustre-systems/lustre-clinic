import { z } from 'zod';
import { UpstreamError } from '../errors.ts';
import { run } from '../run.ts';

/** Worst first. */
const SEVERITIES = ['critical', 'high', 'moderate', 'low', 'info'] as const;

const advisorySchema = z.object({
    url: z.string(),
    title: z.string(),
    severity: z.enum(SEVERITIES),
});
const auditSchema = z.record(z.string(), z.array(advisorySchema));

type Advisory = z.infer<typeof advisorySchema>;

export interface VulnerablePackage {
    name: string;
    severity: Advisory['severity'];
    advisories: Advisory[];
}

function rank(entry: { severity: Advisory['severity'] }): number {
    return SEVERITIES.indexOf(entry.severity);
}

function uniqueAdvisories(advisories: Advisory[]): Advisory[] {
    const byUrl = new Map(advisories.map((advisory) => [advisory.url, advisory]));
    return [...byUrl.values()].sort((a, b) => rank(a) - rank(b));
}

export function parseAudit(output: string): VulnerablePackage[] {
    const report = auditSchema.parse(JSON.parse(output));
    const packages: VulnerablePackage[] = [];
    for (const [name, listed] of Object.entries(report)) {
        const advisories = uniqueAdvisories(listed);
        const worst = advisories[0];
        if (worst) packages.push({ name, severity: worst.severity, advisories });
    }
    return packages.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

export async function readAudit(): Promise<VulnerablePackage[]> {
    // Exits 1 when it finds something, so the output decides whether it worked.
    const result = await run(['bun', 'audit', '--json']);
    if (!result.stdout.trimStart().startsWith('{')) {
        throw new UpstreamError(`bun audit failed: ${result.stderr.trim() || 'no output'}`);
    }
    return parseAudit(result.stdout);
}
