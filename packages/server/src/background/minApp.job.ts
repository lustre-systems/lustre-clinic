import { WS_EVENT } from '@lustre/shared';
import { logger } from '../logger.ts';
import { versionService } from '../modules/version/version.service.ts';
import { broadcast } from '../ws/index.ts';

const CHECK_EVERY_MS = 15_000;

export interface MinAppJob {
    check(): Promise<void>;
    stop(): void;
}

/** Releases are copied in beside the running server, so a newly required app is noticed here. */
export function startMinAppJob(): MinAppJob {
    let known: string | null = null;

    async function check(): Promise<void> {
        const { minApp } = await versionService.info();
        const changed = known !== null && known !== minApp;
        known = minApp;
        if (!changed) return;
        logger.info({ minApp }, 'required app version changed');
        broadcast(WS_EVENT.APP_REQUIRED);
    }

    async function checkSafely(): Promise<void> {
        try {
            await check();
        } catch (err) {
            logger.error({ err }, 'could not check the required app version');
        }
    }

    void checkSafely();
    const timer = setInterval(checkSafely, CHECK_EVERY_MS);
    timer.unref?.();

    return {
        check,
        stop() {
            clearInterval(timer);
        },
    };
}
