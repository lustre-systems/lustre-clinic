import { clinicsRouter } from './clinics/clinics.router.ts';
import { dependenciesRouter } from './dependencies/dependencies.router.ts';
import { router } from './trpc.ts';

export const appRouter = router({
    clinics: clinicsRouter,
    dependencies: dependenciesRouter,
});

export type AppRouter = typeof appRouter;
