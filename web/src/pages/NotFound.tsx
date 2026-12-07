import { Link } from 'react-router';
import { Card, EmptyState, PageShell } from '@/components/ui';

/** Any unknown route (SPEC line 74). The full screen is built by /ui-slice about. */
export function NotFound() {
  return (
    <PageShell title="Not found">
      <Card flush>
        <EmptyState
          icon="search"
          title="Problem not found"
          description="This page does not exist."
          action={
            <Link
              to="/"
              className="inline-flex items-center justify-center gap-2 rounded-ds border border-ds-border px-5 py-2.5 text-[15px] font-medium text-ds-text transition-colors duration-200 hover:border-ds-border-strong hover:bg-ds-canvas"
            >
              Back to all problems
            </Link>
          }
        />
      </Card>
    </PageShell>
  );
}
