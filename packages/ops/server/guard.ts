import { PORT, WEB_DEV_PORT } from './config.ts';
import { ForbiddenError } from './errors.ts';

const PORTS = [PORT, WEB_DEV_PORT];
const HOSTS = PORTS.flatMap((port) => [`localhost:${port}`, `127.0.0.1:${port}`]);
const ORIGINS = HOSTS.map((host) => `http://${host}`);

// There is no login, so a website open in the same browser must not be able to call this server:
// the Host check stops DNS rebinding and the Origin check stops cross-site requests.
export function assertLocalRequest(headers: Headers): void {
    const host = headers.get('host');
    if (!host || !HOSTS.includes(host)) throw new ForbiddenError('Unknown host');

    const origin = headers.get('origin');
    if (origin && !ORIGINS.includes(origin)) throw new ForbiddenError('Unknown origin');
}
