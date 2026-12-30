import { readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { DATA_DIR, DATABASE_PATH } from '../config.ts';
import { readCheckout } from '../deploy/git.ts';
import { recordWalkthrough, videoPath } from './recorder.ts';
import { PHONES, readWalkthrough, slidesKey, type Walkthrough } from './slides.ts';
import { type Recording, WalkthroughStore } from './store.ts';

const VIDEO_DIR = join(DATA_DIR, 'walkthrough');

const store = new WalkthroughStore(DATABASE_PATH);
let running = false;
let lastError: string | null = null;

interface WalkthroughState {
    walkthrough: Walkthrough;
    recording: Recording | null;
    /** The slides changed after the video was made. */
    outdated: boolean;
    running: boolean;
    error: string | null;
}

async function removeOtherRecordings(folder: string): Promise<void> {
    const folders = await readdir(VIDEO_DIR);
    for (const other of folders) {
        if (other !== folder) await rm(join(VIDEO_DIR, other), { recursive: true });
    }
}

async function runRecording(next: string): Promise<void> {
    try {
        const checkout = await readCheckout();
        const walkthrough = await readWalkthrough(checkout.lastRelease ?? '0.0.0', next);
        const at = Date.now();
        // Its own folder, so a recording that fails halfway leaves the last one whole.
        const folder = String(at);
        const phones = await recordWalkthrough(walkthrough, join(VIDEO_DIR, folder));
        const key = slidesKey(walkthrough);
        const commit = checkout.dirty ? `${checkout.commit} plus uncommitted changes` : checkout.commit;
        store.save({ at, folder, commit, slidesKey: key, phones });
        await removeOtherRecordings(folder);
    } catch (error) {
        console.error('walkthrough recording failed', error);
        lastError = error instanceof Error ? error.message : 'Unknown error';
    } finally {
        running = false;
    }
}

export const walkthroughService = {
    async state(next: string): Promise<WalkthroughState> {
        const checkout = await readCheckout();
        const walkthrough = await readWalkthrough(checkout.lastRelease ?? '0.0.0', next);
        const recording = store.read();
        const outdated = recording !== null && recording.slidesKey !== slidesKey(walkthrough);
        return { walkthrough, recording, outdated, running, error: lastError };
    },

    // Takes minutes, so it runs on its own and the page polls state().
    record(next: string): void {
        if (running) return;
        running = true;
        lastError = null;
        void runRecording(next);
    },

    /** The file behind `<phone>.mp4`, for the phones that exist. */
    videoFile(name: string): string | null {
        const phone = PHONES.find((entry) => `${entry}.mp4` === name);
        const recording = store.read();
        return phone && recording ? videoPath(join(VIDEO_DIR, recording.folder), phone) : null;
    },
};
