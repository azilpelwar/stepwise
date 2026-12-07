import { createBrowserRouter, type RouteObject } from 'react-router';
import { AppLayout } from '@/components/AppLayout';
import { About } from '@/pages/About';
import { Catalogue } from '@/pages/Catalogue';
import { NotFound } from '@/pages/NotFound';
import { ProblemPlaceholder } from '@/pages/ProblemPlaceholder';

/** Routes from docs/SCREENS.md. /p/:slug is a placeholder until the Problem slice. */
export const routes: RouteObject[] = [
  {
    element: <AppLayout />,
    children: [
      { path: '/', element: <Catalogue /> },
      { path: '/p/:slug', element: <ProblemPlaceholder /> },
      { path: '/about', element: <About /> },
      { path: '*', element: <NotFound /> },
    ],
  },
];

export const router = createBrowserRouter(routes);
