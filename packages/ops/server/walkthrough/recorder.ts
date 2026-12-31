import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { METRO_PORT, startBundler } from './bundler.ts';
import { Device, isSessionRunning, readSerial, stopSession } from './device.ts';
import { PHONES, type Phone, type Slide, type Walkthrough } from './slides.ts';

const FIRST_BUNDLE_MS = 240_000;
// The sheet opening, and a page turning a little late.
const MARGIN_MS = 1_500;

export function videoPath(directory: string, phone: Phone): string {
    return join(directory, `${phone}.mp4`);
}

function playTime(slides: readonly Slide[]): number {
    let total = MARGIN_MS;
    for (const slide of slides) total += slide.playMs;
    return total;
}

async function recordPhone(
    device: Device,
    phone: Phone,
    slides: readonly Slide[],
    directory: string,
): Promise<void> {
    const opener = await device.waitFor([`walkthrough-${phone}`], FIRST_BUNDLE_MS);
    await device.record(videoPath(directory, phone), async () => {
        await device.tap(opener.at);
        await Bun.sleep(playTime(slides));
    });
}

async function recordPhones(device: Device, walkthrough: Walkthrough, directory: string): Promise<Phone[]> {
    const recorded: Phone[] = [];
    await device.openApp(METRO_PORT);
    for (const phone of PHONES) {
        const slides = walkthrough.slides[phone];
        if (slides.length === 0) continue;
        await recordPhone(device, phone, slides, directory);
        recorded.push(phone);
    }
    return recorded;
}

/** Plays the real What's new on Waydroid and saves one video for each phone that has slides. */
export async function recordWalkthrough(walkthrough: Walkthrough, directory: string): Promise<Phone[]> {
    await mkdir(directory, { recursive: true });
    const wasRunning = await isSessionRunning();
    try {
        const bundler = await startBundler(walkthrough.versions, join(directory, 'bundler.log'));
        try {
            const device = new Device(await readSerial());
            await device.assertAppInstalled();
            try {
                return await recordPhones(device, walkthrough, directory);
            } finally {
                await device.leave(METRO_PORT);
            }
        } finally {
            bundler.stop();
        }
    } finally {
        // It holds a few hundred MB, and it may be another agent's.
        if (!wasRunning) await stopSession();
    }
}
