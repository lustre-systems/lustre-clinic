// Prints the slides a phone on <seen> opens with after updating to <next>. The dashboard runs this instead of
// importing the slides, so it always reads them as they are on disk.
import {
    compareVersions,
    latestRelease,
    planLaunch,
    playTime,
    type ShownSlide,
    slidesFor,
    WHATS_NEW,
} from '../../app/src/screens/settings/data/whatsNew.ts';

const [seen, next] = process.argv.slice(2);
if (!seen || !next) throw new Error('usage: walkthrough.ts <seen> <next>');

// Recording these under another number would show the wrong version, or an older release's slides.
const waiting = WHATS_NEW.map((release) => release.version).filter(
    (version) => compareVersions(version, seen) > 0,
);
if (waiting.length > 0 && !waiting.includes(next)) {
    console.error(`they are written for ${waiting.join(', ')}, not ${next}. Pick that version above.`);
    process.exit(1);
}

const launch = planLaunch({ current: next, seen, upgraded: true });
const newest = latestRelease(next)?.version;
const isNew = launch.versions.length > 0;
const versions = isNew || !newest ? launch.versions : [newest];
function withPlayTime(slide: ShownSlide) {
    return { ...slide, playMs: playTime(slide) };
}

const slides = {
    secretary: slidesFor(versions, 'secretary').map(withPlayTime),
    doctor: slidesFor(versions, 'doctor').map(withPlayTime),
};
console.log(JSON.stringify({ isNew, versions, slides }));
