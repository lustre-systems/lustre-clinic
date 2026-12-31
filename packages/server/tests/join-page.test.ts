import { expect, test } from 'bun:test';
import { type Invitation, invitationOf, joinUrl } from '@lustre/shared';
import { serveJoinPage } from '../src/modules/device/device.http.ts';

const CODE = 'Abc-def_0123456789abcdefghij';
const SERVER = 'http://100.70.1.2:3000';

/** Runs the page's own script on a scanned link and reads what its button opens. */
async function openedBy(scanned: string): Promise<Invitation | null> {
    const page = await serveJoinPage().text();
    const script = /<script>([\s\S]*)<\/script>/.exec(page)?.[1] ?? '';
    const elements: Record<string, { href: string; style: Record<string, string> }> = {};
    const document = {
        getElementById(id: string) {
            elements[id] ??= { href: '', style: {} };
            return elements[id];
        },
    };
    const url = new URL(scanned);
    new Function('location', 'document', script)({ hash: url.hash, origin: url.origin }, document);
    return invitationOf(elements.open?.href ?? '');
}

test('a code from the clinic page opens the app with the server it came from', async () => {
    const opened = await openedBy(joinUrl(SERVER, CODE));
    expect(opened).toEqual({ code: CODE, server: SERVER, tailnetKey: null, controlUrl: null });
});

test('a code with a tailnet key opens the app with the clinic, not with the public page', async () => {
    const tailnetKey = 'tskey-auth-kAbc123CNTRL-xYz789';
    const page = 'https://example.github.io/lustre/join/';
    const opened = await openedBy(joinUrl(SERVER, CODE, { tailnetKey, page }));
    expect(opened).toEqual({ code: CODE, server: SERVER, tailnetKey, controlUrl: null });
});
