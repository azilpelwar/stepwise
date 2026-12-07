/**
 * Route error view: a page's code chunk failed to load (after a redeploy the old hashed assets are gone, NFR-1
 * lazy routes) or a page threw while rendering. Shown inside the app shell instead of the router's default page.
 */
import { Alert, Button, PageShell } from '@/components/ui';

export const ROUTE_ERROR_MESSAGE = 'This page could not load. Reload to get the latest version.';

export function RouteError() {
  return (
    <PageShell title="Page not loaded">
      <Alert
        tone="error"
        action={
          <Button variant="secondary" size="sm" onClick={() => window.location.reload()}>
            Reload
          </Button>
        }
      >
        {ROUTE_ERROR_MESSAGE}
      </Alert>
    </PageShell>
  );
}
