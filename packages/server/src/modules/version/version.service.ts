import type { VersionInfo } from '@lustre/shared';
import { config } from '../../config.ts';
import { releaseService } from '../release/release.service.ts';

// `bun run build:server` inlines LUSTRE_VERSION; a server run from source reports 'dev'.
const SERVER_VERSION = process.env.LUSTRE_VERSION || 'dev';

function newest(a: string, b: string): string {
    return a.localeCompare(b, 'en', { numeric: true }) >= 0 ? a : b;
}

export const versionService = {
    async info(): Promise<VersionInfo> {
        const required = await releaseService.requiredApp();
        const minApp = required ? newest(config.MIN_APP_VERSION, required) : config.MIN_APP_VERSION;
        return { server: SERVER_VERSION, minApp };
    },
};
