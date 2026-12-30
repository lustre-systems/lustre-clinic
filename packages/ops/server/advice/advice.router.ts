import { z } from 'zod';
import { procedure, router } from '../trpc.ts';
import { adviceService } from './advice.service.ts';

const plansInput = z.object({ plans: z.string().trim().min(1).max(10_000) });

export const adviceRouter = router({
    state: procedure.query(() => adviceService.state()),
    start: procedure.mutation(() => adviceService.start()),
    savePlans: procedure.input(plansInput).mutation(({ input }) => adviceService.savePlans(input.plans)),
});
