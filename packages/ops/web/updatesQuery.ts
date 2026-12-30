import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { client } from './trpc.ts';

export const UPDATES_KEY = ['updates'];

/** Sorting reads GitHub again, so new advice also asks for the updates it was written for. */
export function updatesQuery(sortedAt: number | null) {
    return queryOptions({
        queryKey: [...UPDATES_KEY, sortedAt],
        queryFn: () => client.dependencies.updates.query(),
        placeholderData: keepPreviousData,
    });
}
