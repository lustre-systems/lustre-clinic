import type { Checkout } from './git.ts';

interface Situation {
    checkout: Checkout;
    clinics: number;
    entries: number;
}

/** `bun ship` can only send to one server, and the update it signs carries that server's address. */
function clinicBlocker(clinics: number): string | null {
    if (clinics === 1) return null;
    if (clinics === 0) return 'The inventory has no clinic.';
    return `The inventory has ${clinics} clinics, but bun ship can only deploy to one.`;
}

function dirtyBlocker(dirty: boolean): string | null {
    return dirty ? 'This checkout has uncommitted changes.' : null;
}

/** `bun ship deploy` builds the server from the files on disk, so they must be the released ones. */
export function retryBlockers(checkout: Checkout, clinics: number): string[] {
    const blockers = [clinicBlocker(clinics), dirtyBlocker(checkout.dirty)];
    return blockers.filter((blocker) => blocker !== null);
}

/** What `bun ship` would stop on, said before the click. */
export function deployBlockers({ checkout, clinics, entries }: Situation): string[] {
    if (checkout.released) return retryBlockers(checkout, clinics);

    const blockers = [clinicBlocker(clinics), dirtyBlocker(checkout.dirty)];
    if (checkout.branch !== 'main') blockers.push(`This checkout is on ${checkout.branch}, not main.`);
    if (entries === 0) blockers.push('Nothing is under [Unreleased] in CHANGELOG.md.');
    return blockers.filter((blocker) => blocker !== null);
}
