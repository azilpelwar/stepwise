import { createBrowserRouter, type RouteObject } from 'react-router';
import { AppLayout } from '@/components/AppLayout';
import { AboutRoute } from '@/pages/AboutRoute';
import { Catalogue } from '@/pages/Catalogue';
import { NotFound } from '@/pages/NotFound';
import { Problem } from '@/pages/Problem';
import { RouteError } from '@/pages/RouteError';

/** Routes from docs/SCREENS.md. */
export const routes: RouteObject[] = [
  {
    element: <AppLayout />,
    children: [
      {
        // A failed lazy chunk (ProblemView, About) or a render error shows inside the shell, with a Reload action.
        errorElement: <RouteError />,
        children: [
          { path: '/', element: <Catalogue /> },
          { path: '/p/:slug', element: <Problem /> },
          { path: '/about', element: <AboutRoute /> },
          { path: '*', element: <NotFound /> },
        ],
      },
    ],
  },
];

export const router = createBrowserRouter(routes);
