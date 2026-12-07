import { useParams } from 'react-router';
import { Card, EmptyState, PageShell } from '@/components/ui';
import { LinkButton } from '@/components/ui/LinkButton';

/**
 * Temporary `/p/:slug` screen so catalogue rows land inside the shell. The Problem screen slice replaces it.
 */
export function ProblemPlaceholder() {
  const { slug = '' } = useParams();
  return (
    <PageShell title="Problem" description={slug}>
      <Card flush>
        <EmptyState
          icon="info"
          title="This problem screen is not built yet"
          description="The step-by-step view arrives in a later build step."
          action={
            <LinkButton to="/" variant="secondary">
              Back to all problems
            </LinkButton>
          }
        />
      </Card>
    </PageShell>
  );
}
