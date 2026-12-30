import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

export const PORT = Number(process.env.OPS_PORT ?? 4700);
export const WEB_DEV_PORT = 4701;
export const TRPC_ENDPOINT = '/trpc';

export const REPO_ROOT = resolve(import.meta.dirname, '../../..');
export const PLANS_PATH = resolve(import.meta.dirname, '../PLANS.txt');
export const WEB_DIST = resolve(import.meta.dirname, '../dist');

const dataHome = process.env.XDG_DATA_HOME ?? join(homedir(), '.local/share');
export const DATABASE_PATH = process.env.OPS_DB ?? join(dataHome, 'lustre-ops/ops.sqlite');
export const DATA_DIR = dirname(DATABASE_PATH);
export const VIDEO_ENDPOINT = '/walkthrough-video';
