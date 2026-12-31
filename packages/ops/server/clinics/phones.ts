import { z } from 'zod';
import { tunnelReportSchema } from '../../../shared/src/tunnel.ts';
import { UpstreamError } from '../errors.ts';
import { run } from '../run.ts';
import type { Clinic } from './inventory.ts';

// What `lustre tunnel` prints. Names the clinic gave its phones, never a patient.
const phoneSchema = z.object({
    deviceId: z.uuid(),
    label: z.string(),
    role: z.string(),
    enabled: z.boolean(),
    joined: z.boolean(),
    report: tunnelReportSchema.nullable(),
    reportedAt: z.string().nullable(),
});

export const clinicPhonesSchema = z.object({ readAt: z.number(), phones: z.array(phoneSchema) });

export type ClinicPhones = z.infer<typeof clinicPhonesSchema>;

export const ALL_PHONES = 'all';

// The id goes into a shell command on the clinic's machine.
export const switchTunnelInput = z.object({
    id: z.string(),
    deviceId: z.union([z.uuid(), z.literal(ALL_PHONES)]),
    on: z.boolean(),
});

/** The server logs to the same output, so the list is the last line. */
export function parsePhones(output: string, readAt: number): ClinicPhones {
    const last = output.trim().split('\n').at(-1) ?? '';
    return clinicPhonesSchema.parse({ readAt, phones: JSON.parse(last) });
}

async function tunnelCommand(clinic: Clinic, words: string): Promise<ClinicPhones> {
    const script = `cd ${clinic.stackDir} && docker compose exec -T server lustre tunnel ${words}`;
    const command = ['ssh', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=8', clinic.sshHost, script];
    const result = await run(command);
    if (result.exitCode !== 0) {
        const reason = result.stderr.trim() || 'its server may be older than the tunnel';
        throw new UpstreamError(`${clinic.id} did not answer: ${reason}`);
    }
    return parsePhones(result.stdout, Date.now());
}

export function readPhones(clinic: Clinic): Promise<ClinicPhones> {
    return tunnelCommand(clinic, 'status');
}

export function switchTunnel(clinic: Clinic, deviceId: string, on: boolean): Promise<ClinicPhones> {
    return tunnelCommand(clinic, `${on ? 'on' : 'off'} ${deviceId}`);
}
