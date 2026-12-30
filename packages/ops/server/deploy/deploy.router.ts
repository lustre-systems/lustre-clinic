import { z } from 'zod';
import { procedure, router } from '../trpc.ts';
import { deployService } from './deploy.service.ts';
import { DEPLOY_KINDS } from './kinds.ts';

const startInput = z.object({
    action: z.enum([...DEPLOY_KINDS, 'retry']),
    version: z.string(),
    password: z.string().min(1).nullable(),
});

export const deployRouter = router({
    plan: procedure.query(() => deployService.plan()),
    current: procedure.query(() => deployService.current()),
    start: procedure.input(startInput).mutation(({ input }) => deployService.start(input)),
});
