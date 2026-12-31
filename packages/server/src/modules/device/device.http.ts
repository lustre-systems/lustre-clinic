import { APK_PATH } from '@lustre/shared';
import { serverEnvironment } from '../../config.ts';
import { joinPage } from './joinPage.ts';

const APP_SCHEME = serverEnvironment === 'development' ? 'com.lustre.clinic.dev' : 'com.lustre.clinic';

export function serveJoinPage(): Response {
    const page = joinPage({ apkUrl: APK_PATH, appScheme: APP_SCHEME });
    return new Response(page, {
        headers: {
            'content-type': 'text/html; charset=utf-8',
            'cache-control': 'no-store',
            'referrer-policy': 'no-referrer',
        },
    });
}
