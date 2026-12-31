import { logger } from '../logger.ts';
import { tunnelService } from '../modules/tunnel/tunnel.service.ts';

const RETRY_EVERY_MS = 60_000;

/** Phones whose role was taken away while Tailscale could not be reached. */
export function startTailnetRemovalJob(): { stop(): void } {
    async function removeSafely(): Promise<void> {
        try {
            await tunnelService.removeQueued();
        } catch (err) {
            logger.error({ err }, 'could not remove phones from the tailnet');
        }
    }

    void removeSafely();
    const timer = setInterval(removeSafely, RETRY_EVERY_MS);
    timer.unref?.();
    return { stop: () => clearInterval(timer) };
}
