// Prints the slides a phone on <seen> opens with after updating to <next>. The dashboard runs this instead of
// importing the slides, so it always reads them as they are on disk.
import { latestRelease, planLaunch, slidesFor } from '../../app/src/screens/settings/data/whatsNew.ts';

const [seen, next] = process.argv.slice(2);
if (!seen || !next) throw new Error('usage: walkthrough.ts <seen> <next>');

const launch = planLaunch({ current: next, seen, upgraded: true });
const newest = latestRelease(next)?.version;
const isNew = launch.versions.length > 0;
const versions = isNew || !newest ? launch.versions : [newest];
const slides = {
    secretary: slidesFor(versions, 'secretary'),
    doctor: slidesFor(versions, 'doctor'),
};
console.log(JSON.stringify({ isNew, versions, slides }));
