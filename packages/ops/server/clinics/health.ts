import { z } from 'zod';
import type { Clinic } from './inventory.ts';

const TIMEOUT_MS = 8_000;

const healthSchema = z.object({
    result: z.object({ data: z.object({ ok: z.boolean(), migration: z.string().nullable() }) }),
});
const versionSchema = z.object({
    result: z.object({ data: z.object({ server: z.string() }) }),
});

export type ClinicStatus = 'online' | 'unhealthy' | 'offline';

export interface HealthCheck {
    checkedAt: number;
    status: ClinicStatus;
    serverVersion: string | null;
    migration: string | null;
}

async function query<T>(clinic: Clinic, procedure: string, schema: z.ZodType<T>): Promise<T> {
    const response = await fetch(`${clinic.apiUrl}/trpc/${procedure}`, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body = await response.json();
    return schema.parse(body);
}

// Both procedures are open on the clinic server and carry no patient data.
export async function checkHealth(clinic: Clinic): Promise<HealthCheck> {
    const checkedAt = Date.now();
    try {
        const [health, version] = await Promise.all([
            query(clinic, 'health.check', healthSchema),
            query(clinic, 'version', versionSchema),
        ]);
        const { ok, migration } = health.result.data;
        const status = ok ? 'online' : 'unhealthy';
        return { checkedAt, status, serverVersion: version.result.data.server, migration };
    } catch (error) {
        // An unreachable clinic is a result to record, not a failure of this server.
        console.warn(`${clinic.id}: health check failed: ${error instanceof Error ? error.name : 'unknown'}`);
        return { checkedAt, status: 'offline', serverVersion: null, migration: null };
    }
}
