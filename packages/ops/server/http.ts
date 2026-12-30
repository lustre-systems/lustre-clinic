import { join, sep } from 'node:path';
import { fetchRequestHandler } from '@trpc/server/adapters/fetch';
import { PORT, TRPC_ENDPOINT, VIDEO_ENDPOINT, WEB_DIST } from './config.ts';
import { ForbiddenError } from './errors.ts';
import { assertLocalRequest } from './guard.ts';
import { appRouter } from './router.ts';
import { walkthroughService } from './walkthrough/walkthrough.service.ts';

async function serveWeb(pathname: string): Promise<Response> {
    const path = join(WEB_DIST, pathname);
    const file = Bun.file(path);
    const isAsset = path.startsWith(WEB_DIST + sep) && (await file.exists());
    if (isAsset) return new Response(file);

    // Any other path is a page the client router knows.
    return new Response(Bun.file(join(WEB_DIST, 'index.html')));
}

async function serveVideo(name: string): Promise<Response> {
    const path = walkthroughService.videoFile(name);
    const file = path ? Bun.file(path) : null;
    if (!file || !(await file.exists())) return new Response('No such video', { status: 404 });
    return new Response(file);
}

function handleError(error: Error): Response {
    if (error instanceof ForbiddenError) return new Response(error.message, { status: error.status });
    console.error(error);
    return new Response('Internal error', { status: 500 });
}

export function createServer() {
    return Bun.serve({
        // This machine only: the process can reach every clinic and has no login.
        hostname: '127.0.0.1',
        port: PORT,
        // Reading a clinic over SSH can outlast the 10 s default.
        idleTimeout: 60,
        fetch(req) {
            assertLocalRequest(req.headers);
            const { pathname } = new URL(req.url);
            if (pathname.startsWith(`${TRPC_ENDPOINT}/`)) {
                return fetchRequestHandler({ endpoint: TRPC_ENDPOINT, req, router: appRouter });
            }
            if (pathname.startsWith(`${VIDEO_ENDPOINT}/`)) {
                return serveVideo(pathname.slice(VIDEO_ENDPOINT.length + 1));
            }
            return serveWeb(pathname);
        },
        error: handleError,
    });
}
