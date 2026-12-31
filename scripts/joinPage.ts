/** Writes the public copy of the join page. `.github/workflows/pages.yml` publishes it. */
import { join } from 'node:path';
import { joinPage } from '../packages/server/src/modules/device/joinPage.ts';
import { PUBLIC_APK_URL } from '../packages/shared/src/constants.ts';

const folder = process.argv[2];
if (!folder) {
    console.error('usage: bun scripts/joinPage.ts <folder>');
    process.exit(1);
}
const page = joinPage({ apkUrl: PUBLIC_APK_URL, appScheme: 'com.lustre.clinic' });
await Bun.write(join(folder, 'join/index.html'), page);
