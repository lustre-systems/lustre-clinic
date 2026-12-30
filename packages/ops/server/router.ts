import { adviceRouter } from './advice/advice.router.ts';
import { clinicsRouter } from './clinics/clinics.router.ts';
import { dependenciesRouter } from './dependencies/dependencies.router.ts';
import { deployRouter } from './deploy/deploy.router.ts';
import { router } from './trpc.ts';
import { upgradesRouter } from './upgrades/upgrades.router.ts';
import { walkthroughRouter } from './walkthrough/walkthrough.router.ts';

export const appRouter = router({
    advice: adviceRouter,
    clinics: clinicsRouter,
    deploy: deployRouter,
    dependencies: dependenciesRouter,
    upgrades: upgradesRouter,
    walkthrough: walkthroughRouter,
});

export type AppRouter = typeof appRouter;
