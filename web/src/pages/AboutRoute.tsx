/**
 * `/about` as its own chunk: About renders a live ArrayView, so it pulls the visualization primitives, which stay
 * off the catalogue's critical path (NFR-1).
 */
import { lazy, Suspense } from 'react';
import { PageShell, SkeletonCard } from '@/components/ui';

const About = lazy(() => import('./About').then((m) => ({ default: m.About })));

export function AboutRoute() {
  return (
    <Suspense
      fallback={
        <PageShell title="About Stepwise">
          <SkeletonCard label="Loading About" />
        </PageShell>
      }
    >
      <About />
    </Suspense>
  );
}
