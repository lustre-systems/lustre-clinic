/**
 * Puts the staged production APK on GitHub, for phones that are not on the
 * clinic's tailnet yet. It always sits in one release called "app", so the link
 * on the join page never changes. Uploads nothing when GitHub has this build.
 */
import { join } from 'node:path';
import { $ } from 'bun';

const ANDROID = join(import.meta.dirname, '../dist/releases/android');
const APK = join(ANDROID, 'lustre.apk');
const RELEASE = 'app';

async function publishedNotes(): Promise<string | null> {
    const view = await $`gh release view ${RELEASE} --json body --jq .body`.quiet().nothrow();
    return view.exitCode === 0 ? view.stdout.toString().trim() : null;
}

const { version, versionCode } = await Bun.file(join(ANDROID, 'latest.json')).json();
const notes = `Lustre ${version} for Android (build ${versionCode}). It needs a role code from a clinic to do anything.`;
const published = await publishedNotes();

if (published === notes) {
    console.log(`GitHub already has Lustre ${version} (build ${versionCode}).`);
} else {
    if (published === null) {
        await $`gh release create ${RELEASE} --title "Lustre for Android" --notes "Uploading" --latest=false`;
    }
    await $`gh release upload ${RELEASE} ${APK} --clobber`;
    // Last, so an upload that failed is tried again.
    await $`gh release edit ${RELEASE} --notes ${notes}`;
    console.log(`Published Lustre ${version} (build ${versionCode}).`);
}
