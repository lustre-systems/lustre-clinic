import { z } from 'zod';
import { procedure, router } from '../trpc.ts';
import { upgradesService } from './upgrades.service.ts';

const batchInput = z.object({ branches: z.array(z.string()).min(1) });

export const upgradesRouter = router({
    current: procedure.query(() => upgradesService.current()),
    start: procedure.input(batchInput).mutation(({ input }) => upgradesService.start(input.branches)),
});
