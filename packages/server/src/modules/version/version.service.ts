import type { VersionInfo } from '@lustre/shared';
import { config } from '../../config.ts';

// `bun run build:server` inlines LUSTRE_VERSION; a server run from source reports 'dev'.
const SERVER_VERSION = process.env.LUSTRE_VERSION || 'dev';

export const versionService = {
    info(): VersionInfo {
        return { server: SERVER_VERSION, minApp: config.MIN_APP_VERSION };
    },
};
