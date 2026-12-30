import type { DeployAction, DeployKind } from '../../server/deploy/kinds.ts';

export const KIND_LABELS: Record<DeployKind, { name: string; effect: string }> = {
    patch: { name: 'Quiet update', effect: 'Phones switch to it the next time the app is opened.' },
    screen: { name: 'Update now', effect: 'Phones show a download screen and restart into it.' },
    minor: {
        name: 'Update now, minor version',
        effect: 'Phones show a download screen and restart into it.',
    },
    apk: { name: 'New APK', effect: 'Phones show a banner, and someone taps Install on each one.' },
    major: {
        name: 'New APK, major version',
        effect: 'For a change the server and app must take together. Someone taps Install on each phone.',
    },
};

export function actionName(action: DeployAction): string {
    return action === 'retry' ? 'Sent again' : KIND_LABELS[action].name;
}
