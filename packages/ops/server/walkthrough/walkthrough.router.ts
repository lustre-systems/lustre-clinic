import { z } from 'zod';
import { procedure, router } from '../trpc.ts';
import { walkthroughService } from './walkthrough.service.ts';

const nextInput = z.object({ next: z.string().regex(/^\d+\.\d+\.\d+$/) });

export const walkthroughRouter = router({
    state: procedure.input(nextInput).query(({ input }) => walkthroughService.state(input.next)),
    record: procedure.input(nextInput).mutation(({ input }) => walkthroughService.record(input.next)),
});
