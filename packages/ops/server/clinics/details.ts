import { z } from 'zod';
import { UpstreamError } from '../errors.ts';
import { run } from '../run.ts';
import type { Clinic } from './inventory.ts';

const licenseSchema = z.object({
    clinicId: z.string(),
    state: z.enum(['missing', 'active', 'ending', 'expired']),
    until: z.string().nullable(),
    enforced: z.boolean(),
});

export const detailsSchema = z.object({
    readAt: z.number(),
    lastBackup: z.object({ at: z.string(), bytes: z.number() }).nullable(),
    driveSignInNeededSince: z.string().nullable(),
    license: licenseSchema.nullable(),
    diskUsedPercent: z.number().nullable(),
});

export type ClinicDetails = z.infer<typeof detailsSchema>;
type License = z.infer<typeof licenseSchema>;

const backupMarkerSchema = z.object({ at: z.string(), bytes: z.number() });
const offsiteStateSchema = z.object({ reauthorizationRequiredSince: z.string() });

// Only markers and counters: nothing here reads a patient table or a dump.
function script(clinic: Clinic): string {
    return [
        `cd ${clinic.stackDir} || exit 1`,
        "echo '@@backup'",
        'cat backups/last-success.json 2>/dev/null',
        "echo; echo '@@offsite'",
        'cat backups/offsite-state.json 2>/dev/null',
        "echo; echo '@@license'",
        'docker compose exec -T server lustre license status 2>/dev/null',
        "echo; echo '@@disk'",
        'df -P . | tail -1',
    ].join('\n');
}

function splitSections(output: string): Record<string, string> {
    const sections: Record<string, string> = {};
    let current = '';
    for (const line of output.split('\n')) {
        if (line.startsWith('@@')) {
            current = line.slice(2);
            sections[current] = '';
        } else if (current) {
            sections[current] += `${line}\n`;
        }
    }
    return sections;
}

function parseJson<T>(text: string | undefined, schema: z.ZodType<T>): T | null {
    if (!text?.trim()) return null;
    return schema.parse(JSON.parse(text));
}

// The line printed by packages/server/scripts/license.ts.
export function parseLicense(text: string): License | null {
    const match = /Clinic (\S+): (\w+)(?:, until (\d{4}-\d{2}-\d{2}))?( \(licensing is switched off)?/.exec(
        text,
    );
    if (!match) return null;
    return licenseSchema.parse({
        clinicId: match[1],
        state: match[2],
        until: match[3] ?? null,
        enforced: match[4] === undefined,
    });
}

export function parseDetails(output: string, readAt: number): ClinicDetails {
    const sections = splitSections(output);
    const marker = parseJson(sections.backup, backupMarkerSchema);
    const offsite = parseJson(sections.offsite, offsiteStateSchema);
    const disk = /(\d+)%/.exec(sections.disk ?? '');
    return {
        readAt,
        lastBackup: marker,
        driveSignInNeededSince: offsite?.reauthorizationRequiredSince ?? null,
        license: parseLicense(sections.license ?? ''),
        diskUsedPercent: disk ? Number(disk[1]) : null,
    };
}

export async function readDetails(clinic: Clinic): Promise<ClinicDetails> {
    const command = ['ssh', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=8', clinic.sshHost, script(clinic)];
    const result = await run(command);
    if (result.exitCode !== 0) {
        throw new UpstreamError(`SSH to ${clinic.id} failed: ${result.stderr.trim() || 'timed out'}`);
    }
    return parseDetails(result.stdout, Date.now());
}
