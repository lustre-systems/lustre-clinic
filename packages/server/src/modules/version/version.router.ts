import { publicProcedure } from '../../trpc/init.ts';
import { versionService } from './version.service.ts';

export const versionProcedure = publicProcedure.query(() => versionService.info());
