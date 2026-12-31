import { z } from 'zod';

// Two of these have to fit in the 5 s the app waits for an answer.
const TIMEOUT_MS = 2_000;
const TOKEN_SKEW_MS = 60_000;

const tokenSchema = z.object({ access_token: z.string(), expires_in: z.number() });
const keySchema = z.object({ id: z.string(), key: z.string() });
const deviceSchema = z.object({ hostname: z.string(), tags: z.array(z.string()).default([]) });

export interface TailscaleCredentials {
    clientId: string;
    clientSecret: string;
    /** The tag every phone gets. The access policy decides what it may reach. */
    phoneTag: string;
    apiUrl: string;
}

export interface JoinKey {
    id: string;
    key: string;
}

export type TailnetDevice = z.infer<typeof deviceSchema>;

/** Carries a status and nothing Tailscale said, which could quote a key back. */
export class TailscaleError extends Error {
    readonly status: number;

    constructor(what: string, status: number) {
        super(`Tailscale refused to ${what} (HTTP ${status})`);
        this.name = 'TailscaleError';
        this.status = status;
    }
}

function isGone(error: unknown): boolean {
    return error instanceof TailscaleError && error.status === 404;
}

export class TailscaleApi {
    private token: { value: string; expiresAt: number } | null = null;

    constructor(private readonly credentials: TailscaleCredentials) {}

    async createKey(expirySeconds: number): Promise<JoinKey> {
        const create = {
            reusable: false,
            ephemeral: false,
            preauthorized: true,
            tags: [this.credentials.phoneTag],
        };
        const body = { capabilities: { devices: { create } }, expirySeconds, description: 'Lustre phone' };
        const response = await this.call('create a key', 'POST', '/tailnet/-/keys', body);
        const created = await response.json();
        return keySchema.parse(created);
    }

    async cancelKey(id: string): Promise<void> {
        await this.remove('cancel a key', `/tailnet/-/keys/${encodeURIComponent(id)}`);
    }

    /** Null when there is no such device. */
    async device(nodeId: string): Promise<TailnetDevice | null> {
        const path = `/device/${encodeURIComponent(nodeId)}`;
        let response: Response;
        try {
            response = await this.call('read a device', 'GET', path);
        } catch (error) {
            if (isGone(error)) return null;
            throw error;
        }
        const found = await response.json();
        return deviceSchema.parse(found);
    }

    async removeDevice(nodeId: string): Promise<void> {
        await this.remove('remove a device', `/device/${encodeURIComponent(nodeId)}`);
    }

    private async remove(what: string, path: string): Promise<void> {
        try {
            await this.call(what, 'DELETE', path);
        } catch (error) {
            if (!isGone(error)) throw error;
        }
    }

    private async call(what: string, method: string, path: string, body?: unknown): Promise<Response> {
        const token = await this.accessToken();
        const headers: Record<string, string> = { authorization: `Bearer ${token}` };
        if (body !== undefined) headers['content-type'] = 'application/json';

        const response = await fetch(`${this.credentials.apiUrl}/api/v2${path}`, {
            method,
            headers,
            body: body === undefined ? undefined : JSON.stringify(body),
            signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!response.ok) throw new TailscaleError(what, response.status);
        return response;
    }

    private async accessToken(): Promise<string> {
        if (this.token && Date.now() < this.token.expiresAt) return this.token.value;

        const { clientId, clientSecret, apiUrl } = this.credentials;
        const form = new URLSearchParams({ client_id: clientId, client_secret: clientSecret });
        const response = await fetch(`${apiUrl}/api/v2/oauth/token`, {
            method: 'POST',
            body: form,
            signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!response.ok) throw new TailscaleError('sign the server in', response.status);

        const answer = tokenSchema.parse(await response.json());
        const expiresAt = Date.now() + answer.expires_in * 1000 - TOKEN_SKEW_MS;
        this.token = { value: answer.access_token, expiresAt };
        return answer.access_token;
    }
}
