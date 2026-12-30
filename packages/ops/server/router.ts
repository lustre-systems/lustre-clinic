import { adviceRouter } from './advice/advice.router.ts';
import { clinicsRouter } from './clinics/clinics.router.ts';
import { dependenciesRouter } from './dependencies/dependencies.router.ts';
import { router } from './trpc.ts';
import { upgradesRouter } from './upgrades/upgrades.router.ts';

export const appRouter = router({
    advice: adviceRouter,
    clinics: clinicsRouter,
    dependencies: dependenciesRouter,
    upgrades: upgradesRouter,
});

export type AppRouter = typeof appRouter;
