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

/** What `bun ship` would stop on, said before the click. */
export function deployBlockers({ checkout, clinics, entries }: Situation): string[] {
    const blockers = [clinicBlocker(clinics)];
    if (checkout.released) return blockers.filter((blocker) => blocker !== null);

    if (checkout.branch !== 'main') blockers.push(`This checkout is on ${checkout.branch}, not main.`);
    if (checkout.dirty) blockers.push('This checkout has uncommitted changes.');
    if (entries === 0) blockers.push('Nothing is under [Unreleased] in CHANGELOG.md.');
    return blockers.filter((blocker) => blocker !== null);
}

export function retryBlockers(clinics: number): string[] {
    const blocker = clinicBlocker(clinics);
    return blocker ? [blocker] : [];
}
