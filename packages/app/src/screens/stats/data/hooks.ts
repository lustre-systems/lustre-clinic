import type { ErrorCode } from '@lustre/shared';
import { useQuery } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { dataGeneration, errorCodeOf, subscribeToDataReset, useTRPC } from '../../../api';
import type { DateRange } from '../money';
import type { OutstandingReport, StatsFigures, TakingsReport } from './types';

export type QueryResult<T> = {
    data: T | undefined;
    isLoading: boolean;
    error: ErrorCode | null;
    refetch: () => void;
};

type RawQuery = {
    data: unknown;
    isPending: boolean;
    error: unknown;
    refetch: () => unknown;
};

function shape<T>(query: RawQuery): QueryResult<T> {
    return {
        data: query.data as T | undefined,
        isLoading: query.isPending,
        error: query.error ? errorCodeOf(query.error) : null,
        refetch: () => {
            void query.refetch();
        },
    };
}

function useFreshAfterReset(): void {
    useSyncExternalStore(subscribeToDataReset, dataGeneration);
}

export function useTakings(range: DateRange): QueryResult<TakingsReport> {
    useFreshAfterReset();
    const trpc = useTRPC();
    return shape(useQuery(trpc.balance.takings.queryOptions(range)));
}

export function useOutstanding({ enabled }: { enabled: boolean }): QueryResult<OutstandingReport> {
    useFreshAfterReset();
    const trpc = useTRPC();
    return shape(useQuery({ ...trpc.balance.outstanding.queryOptions({}), enabled }));
}

export function useStatsOverview(
    range: DateRange,
    { enabled = true, withExpenses = false }: { enabled?: boolean; withExpenses?: boolean } = {},
): QueryResult<StatsFigures> {
    useFreshAfterReset();
    const trpc = useTRPC();
    return shape(useQuery({ ...trpc.stats.overview.queryOptions({ ...range, withExpenses }), enabled }));
}

export function useStatsTrend(ranges: DateRange[], withExpenses = false): QueryResult<StatsFigures[]> {
    useFreshAfterReset();
    const trpc = useTRPC();
    const periods = ranges.map((range) => ({ ...range, withExpenses }));
    return shape(useQuery(trpc.stats.trend.queryOptions({ periods })));
}
