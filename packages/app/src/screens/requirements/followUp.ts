import type { FollowUp } from '../day/data/types';

export interface FollowUpLists {
    /** Groups with something the patient has not been told yet. */
    toTell: FollowUp[];
    /** Groups that were told and have not come back. */
    waiting: FollowUp[];
    waitingPatients: number;
}

function onlyWith(groups: readonly FollowUp[], status: 'pending' | 'requested'): FollowUp[] {
    return groups.flatMap((group) => {
        const items = group.items.filter((item) => item.status === status);
        return items.length > 0 ? [{ ...group, items }] : [];
    });
}

export function followUpLists(groups: readonly FollowUp[]): FollowUpLists {
    const waiting = onlyWith(groups, 'requested');
    const waitingPatients = new Set(waiting.map((group) => group.patient.id)).size;
    return { toTell: onlyWith(groups, 'pending'), waiting, waitingPatients };
}
