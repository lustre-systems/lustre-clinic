import { z } from 'zod';
import { procedure, router } from '../trpc.ts';
import { deployService } from './deploy.service.ts';
import { releaseSchema } from './store.ts';

const startInput = z.object({
    release: releaseSchema.nullable(),
    version: z.string(),
    password: z.string().min(1).nullable(),
});

export const deployRouter = router({
    plan: procedure.query(() => deployService.plan()),
    current: procedure.query(() => deployService.current()),
    start: procedure.input(startInput).mutation(({ input }) => deployService.start(input)),
});
