import qrcode from 'qrcode-generator';

export const GRANT_PREFIX = 'lustre-grant:v1:';

export const GRANT_TTL_MINUTES = 30;

export const MAX_DEVICE_LABEL = 60;

export const DEVICE_TOKEN_HEADER = 'authorization';

export function grantPayload(code: string): string {
    return `${GRANT_PREFIX}${code}`;
}

export const JOIN_PATH = '/join';

export const JOIN_APP_PATH = 'join';

/** What a printed role code carries. The key and what follows it exist only on a server that can add phones to the tailnet. */
export interface Invitation {
    code: string;
    server: string | null;
    tailnetKey: string | null;
    /** Only a test tailnet has its own. */
    controlUrl: string | null;
}

/**
 * Everything after the # stays in the browser: neither the code nor the key is
 * sent to whoever serves the page. `page` is a public copy of the join page, for
 * a phone that cannot open the clinic's own before it is on the tailnet.
 */
export function joinUrl(
    server: string,
    code: string,
    extras: { tailnetKey?: string | null; controlUrl?: string | null; page?: string | null } = {},
): string {
    const base = server.replace(/\/+$/, '');
    const { tailnetKey, controlUrl, page } = extras;
    if (!tailnetKey) return `${base}${JOIN_PATH}#${code}`;

    const params = [
        `code=${code}`,
        `server=${encodeURIComponent(base)}`,
        `key=${encodeURIComponent(tailnetKey)}`,
    ];
    if (controlUrl) params.push(`control=${encodeURIComponent(controlUrl)}`);
    return `${page || `${base}${JOIN_PATH}`}#${params.join('&')}`;
}

const CODE = /^[A-Za-z0-9_-]{16,128}$/;

export function grantCodeOf(scanned: string): string | null {
    return invitationOf(scanned)?.code ?? null;
}

/** Reads a role code from the camera or from the link the join page opens the app with. */
export function invitationOf(scanned: string): Invitation | null {
    const text = scanned.trim();
    const bare = text.startsWith(GRANT_PREFIX)
        ? text.slice(GRANT_PREFIX.length)
        : (JOIN_PAGE.exec(text)?.[1] ?? null);
    if (bare !== null) {
        return CODE.test(bare) ? { code: bare, server: null, tailnetKey: null, controlUrl: null } : null;
    }

    const query = APP_JOIN.exec(text)?.[1] ?? JOIN_PAGE_PARAMS.exec(text)?.[1];
    const params = query === undefined ? null : parseParams(query);
    const code = params?.get('code');
    if (!params || !code || !CODE.test(code)) return null;
    const key = params.get('key');
    return {
        code,
        server: webAddress(params.get('server')),
        tailnetKey: key && KEY.test(key) ? key : null,
        controlUrl: webAddress(params.get('control')),
    };
}

const KEY = /^[A-Za-z0-9_-]{8,256}$/;

const JOIN_PAGE = new RegExp(`^https?://[^/?#]+${JOIN_PATH}/?#([^#?&=]+)$`);
// Any path that ends in /join, because the public copy does not sit at the root.
const JOIN_PAGE_PARAMS = new RegExp(`^https?://[^?#]+${JOIN_PATH}/?#(.+)$`);
const APP_JOIN = new RegExp(`^[a-z][a-z0-9.+-]*://${JOIN_APP_PATH}/?\\?(.*)$`, 'i');

function webAddress(value: string | undefined): string | null {
    return value && /^https?:\/\/[^\s]+$/.test(value) ? value : null;
}

function parseParams(query: string): Map<string, string> | null {
    const params = new Map<string, string>();
    for (const pair of query.split('&')) {
        const [key, value = ''] = pair.split('=');
        if (!key) continue;
        try {
            params.set(decodeURIComponent(key), decodeURIComponent(value));
        } catch {
            return null;
        }
    }
    return params;
}

export function joinLinkOf(link: string): Invitation | null {
    return APP_JOIN.test(link.trim()) ? invitationOf(link) : null;
}

export function qrModules(text: string): boolean[][] {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const count = qr.getModuleCount();
    return Array.from({ length: count }, (_, row) =>
        Array.from({ length: count }, (_, col) => qr.isDark(row, col)),
    );
}
