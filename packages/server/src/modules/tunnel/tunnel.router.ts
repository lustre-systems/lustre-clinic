import { tunnelCountsSchema, tunnelReportSchema } from '@lustre/shared';
import { deviceProcedure, router } from '../../trpc/init.ts';
import { joinedInput, rolledBackInput } from './tunnel.schema.ts';
import { tunnelService } from './tunnel.service.ts';

// Stays outside the license: a locked phone still has to reach the server to unlock.
export const tunnelRouter = router({
    state: deviceProcedure.query(({ ctx }) => tunnelService.state(ctx.caller)),

    invite: deviceProcedure.mutation(({ ctx }) => tunnelService.invite(ctx.caller)),

    joined: deviceProcedure
        .input(joinedInput)
        .mutation(({ input, ctx }) => tunnelService.joined(ctx.caller, input.nodeId, input.onlyWay)),

    report: deviceProcedure
        .input(tunnelReportSchema)
        .mutation(({ input, ctx }) => tunnelService.report(ctx.caller, input)),

    count: deviceProcedure
        .input(tunnelCountsSchema)
        .mutation(({ input, ctx }) => tunnelService.count(ctx.caller, input)),

    rolledBack: deviceProcedure
        .input(rolledBackInput)
        .mutation(({ input, ctx }) => tunnelService.rolledBack(ctx.caller, input.reason)),
});
