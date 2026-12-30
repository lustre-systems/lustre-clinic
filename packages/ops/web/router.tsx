import { createRootRoute, createRoute, createRouter } from '@tanstack/react-router';
import { Shell } from './components/Shell.tsx';
import { ClinicsPage } from './pages/ClinicsPage.tsx';
import { DependenciesPage } from './pages/DependenciesPage.tsx';

const rootRoute = createRootRoute({ component: Shell });
const clinicsRoute = createRoute({ getParentRoute: () => rootRoute, path: '/', component: ClinicsPage });
const dependenciesRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/dependencies',
    component: DependenciesPage,
});

const routeTree = rootRoute.addChildren([clinicsRoute, dependenciesRoute]);

export const router = createRouter({ routeTree });

declare module '@tanstack/react-router' {
    interface Register {
        router: typeof router;
    }
}
