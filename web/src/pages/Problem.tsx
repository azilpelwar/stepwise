/**
 * Problem screen (`/p/:id`, docs/SCREENS.md): loads the problem (FR-55) and its lazy module chunk (NFR-1).
 * Old links by slug (`/p/two-sum`) still load, then the address is replaced with `/p/<id>` (D-057).
 * Loading → skeleton shaped like Stage 1; 404 → Not found (EC-1); other errors → the API message + Try again
 * (EC-13); success → `ProblemView`.
 */
import { lazy, Suspense, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Navigate, useLocation, useParams } from 'react-router';
import { ApiError } from '@/api/client';
import type { ProblemListItem } from '@/api/types';
import { Alert, Button, Card, PageShell, Skeleton } from '@/components/ui';
import { problemsQueryKey } from '@/hooks/useCatalog';
import { useProblem, useProblemModule } from '@/hooks/useProblem';
import { NotFound } from './NotFound';

/**
 * The Stage 1/2 view, the panel views and the player are their own chunk (NFR-1): the catalogue never downloads
 * them, and a problem page starts fetching the chunk on its first render, in parallel with the API call and the
 * problem's module chunk. A failed load is caught here (the prefetch) and by `React.lazy`, whose rejection reaches
 * the route's error view (`RouteError`).
 */
const loadProblemView = () => import('./ProblemView');
const ProblemView = lazy(() => loadProblemView().then((m) => ({ default: m.ProblemView })));
import '@/problem/problem.css';

export function ProblemSkeleton() {
  return (
    <div role="status" aria-label="Loading problem" data-testid="problem-skeleton">
      <div className="border-b border-ds-border bg-ds-card">
        <div className="sw-wrap sw-band">
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-6 w-80" />
        </div>
      </div>
      <div className="sw-wrap sw-main">
        <div className="sw-grid" data-stage="1">
          <div className="sw-col">
            <Card>
              <Skeleton className="mb-4 h-5 w-32" />
              <Skeleton className="mb-2 h-4 w-full" />
              <Skeleton className="mb-2 h-4 w-5/6" />
              <Skeleton className="mb-6 h-4 w-2/3" />
              <Skeleton className="mb-3 h-24 w-full" />
              <Skeleton className="h-40 w-full" />
            </Card>
          </div>
          <div className="sw-col">
            <Card>
              <Skeleton className="mb-6 h-16 w-full" />
              <Skeleton className="mx-auto mb-6 h-14 w-2/3" />
              <Skeleton className="mb-4 h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </Card>
          </div>
          <div className="sw-full">
            <Card>
              <Skeleton className="mb-3 h-5 w-40" />
              <Skeleton className="mb-2 h-3 w-1/2" />
              <Skeleton className="h-3 w-2/3" />
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}

function ProblemError({ message, onRetry, retrying }: { message: string; onRetry: () => void; retrying: boolean }) {
  return (
    <PageShell title="Problem">
      <Alert
        tone="error"
        action={
          <Button variant="secondary" size="sm" onClick={onRetry} loading={retrying}>
            Try again
          </Button>
        }
      >
        {message}
      </Alert>
    </PageShell>
  );
}

/** `ref` is all digits for an id (slugs always contain a letter, D-057). */
const isIdRef = (ref: string) => /^[0-9]+$/.test(ref);

export function Problem() {
  const { ref = '' } = useParams();
  const location = useLocation();
  const queryClient = useQueryClient();
  const problem = useProblem(ref);
  // The module chunk is keyed by slug. Known at once for a slug link, or for an id when the catalogue list is
  // already cached (the usual path); on a cold /p/<id> it is known when the problem arrives.
  const cachedList = isIdRef(ref) ? queryClient.getQueryData<ProblemListItem[]>(problemsQueryKey) : undefined;
  const slug = isIdRef(ref) ? (cachedList?.find((p) => String(p.id) === ref)?.slug ?? problem.data?.slug) : ref;
  const mod = useProblemModule(slug);
  useEffect(() => {
    loadProblemView().catch(() => {});
  }, []);

  if (problem.error) {
    if (problem.error instanceof ApiError && problem.error.status === 404) {
      return (
        <NotFound description="There is no problem at this address. Check the link, or pick a problem from the list." />
      );
    }
    return (
      <ProblemError
        message={problem.error.message}
        onRetry={() => void problem.refetch()}
        retrying={problem.isFetching}
      />
    );
  }
  if (mod.error) {
    return (
      <ProblemError
        message="The animation for this problem could not be loaded. Check your connection and try again."
        onRetry={() => void mod.refetch()}
        retrying={mod.isFetching}
      />
    );
  }
  // An old slug link (or any other spelling) moves to the canonical /p/<id>, keeping the deep-link params.
  if (problem.data && ref !== String(problem.data.id)) {
    return <Navigate replace to={`/p/${problem.data.id}${location.search}${location.hash}`} />;
  }
  if (problem.isPending || mod.isPending) return <ProblemSkeleton />;
  if (!mod.data) {
    return (
      <PageShell title={`${problem.data.lcNumber}. ${problem.data.title}`}>
        <Alert tone="info">The step-by-step view of this problem is not available yet.</Alert>
      </PageShell>
    );
  }
  return (
    <Suspense fallback={<ProblemSkeleton />}>
      <ProblemView key={problem.data.slug} problem={problem.data} module={mod.data} />
    </Suspense>
  );
}
