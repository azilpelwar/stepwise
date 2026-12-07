import { createBrowserRouter, type RouteObject } from 'react-router';
import { AppLayout } from '@/components/AppLayout';
import { About } from '@/pages/About';
import { Catalogue } from '@/pages/Catalogue';
import { NotFound } from '@/pages/NotFound';
import { Problem } from '@/pages/Problem';

/** Routes from docs/SCREENS.md. */
export const routes: RouteObject[] = [
  {
    element: <AppLayout />,
    children: [
      { path: '/', element: <Catalogue /> },
      { path: '/p/:slug', element: <Problem /> },
      { path: '/about', element: <About /> },
      { path: '*', element: <NotFound /> },
    ],
  },
];

export const router = createBrowserRouter(routes);
