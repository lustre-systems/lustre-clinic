import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import type { inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from '../server/router.ts';
import { client } from './trpc.ts';

type DeployOutputs = inferRouterOutputs<AppRouter>['deploy'];
export type DeployPlan = DeployOutputs['plan'];
export type DeployRun = NonNullable<DeployOutputs['current']>;

/** A deploy moves the changelog and tags the commit, so one that starts or ends asks for the plan again. */
export function deployPlanQuery(run: DeployRun | null) {
    return queryOptions({
        queryKey: ['deployPlan', run?.startedAt, run?.status],
        queryFn: () => client.deploy.plan.query(),
        placeholderData: keepPreviousData,
    });
}
