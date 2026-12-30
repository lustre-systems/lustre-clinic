import { z } from 'zod';
import { procedure, router } from '../trpc.ts';
import { upgradesService } from './upgrades.service.ts';

const branchInput = z.object({ branch: z.string() });

export const upgradesRouter = router({
    threads: procedure.query(() => upgradesService.threads()),
    start: procedure.input(branchInput).mutation(({ input }) => upgradesService.start(input.branch)),
});
