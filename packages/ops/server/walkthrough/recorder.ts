import { mkdir, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { METRO_PORT, startBundler } from './bundler.ts';
import { Device, isSessionRunning, readSerial, stopSession } from './device.ts';
import { PHONES, type Phone, type Walkthrough } from './slides.ts';

const FIRST_BUNDLE_MS = 240_000;
const READING_MS = 3_500;
const CLOSING_MS = 1_000;

export function videoPath(directory: string, phone: Phone): string {
    return join(directory, `${phone}.mp4`);
}

async function playSlides(device: Device, slideCount: number): Promise<void> {
    for (let slide = 1; slide <= slideCount; slide++) {
        const testId = slide === slideCount ? 'whats-new-done' : 'whats-new-next';
        const button = await device.waitFor([testId]);
        await Bun.sleep(READING_MS);
        await device.tap(button.at);
    }
    await Bun.sleep(CLOSING_MS);
}

async function recordPhone(device: Device, phone: Phone, slides: number, directory: string): Promise<void> {
    const opener = await device.waitFor([`walkthrough-${phone}`], FIRST_BUNDLE_MS);
    const path = videoPath(directory, phone);
    const unfinished = `${path}.part`;
    await device.record(unfinished, async () => {
        await device.tap(opener.at);
        await playSlides(device, slides);
    });
    await rename(unfinished, path);
}

async function recordPhones(device: Device, walkthrough: Walkthrough, directory: string): Promise<Phone[]> {
    const recorded: Phone[] = [];
    await device.openApp(METRO_PORT);
    for (const phone of PHONES) {
        const slides = walkthrough.slides[phone].length;
        if (slides === 0) continue;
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
            const recorded = await recordPhones(device, walkthrough, directory);
            await device.closeApp();
            await device.releasePort(METRO_PORT);
            return recorded;
        } finally {
            bundler.stop();
        }
    } finally {
        // It holds a few hundred MB, and it may be another agent's.
        if (!wasRunning) await stopSession();
    }
}
