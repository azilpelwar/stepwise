import { createBrowserRouter, type RouteObject } from 'react-router';
import { AppLayout } from '@/components/AppLayout';
import { Home } from '@/pages/Home';
import { NotFound } from '@/pages/NotFound';

/** Routes from docs/SCREENS.md. Later screens: /p/:slug (Problem), /about (About). */
export const routes: RouteObject[] = [
  {
    element: <AppLayout />,
    children: [
      { path: '/', element: <Home /> },
      { path: '*', element: <NotFound /> },
    ],
  },
];

export const router = createBrowserRouter(routes);
