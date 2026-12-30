import { z } from 'zod';
import { procedure, router } from '../trpc.ts';
import { readUpdates, requestUpdate } from './updates.ts';

const branchInput = z.object({ branch: z.string() });

export const dependenciesRouter = router({
    updates: procedure.query(() => readUpdates()),
    requestUpdate: procedure.input(branchInput).mutation(({ input }) => requestUpdate(input.branch)),
});
