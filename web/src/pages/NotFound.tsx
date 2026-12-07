import { Card, EmptyState, PageShell } from '@/components/ui';
import { LinkButton } from '@/components/ui/LinkButton';

/**
 * Not found (SPEC line 74, docs/SCREENS.md): unknown routes and, from the Problem screen, unknown slugs.
 * One view for both, titled "Problem not found", with "Back to all problems" as the only action.
 */
export function NotFound({
  description = 'There is no problem or page at this address. Check the link, or pick a problem from the list.',
}: {
  description?: string;
}) {
  return (
    <PageShell title="Not found">
      <Card flush>
        <EmptyState
          icon="search"
          headingLevel={2}
          title="Problem not found"
          description={description}
          action={<LinkButton to="/">Back to all problems</LinkButton>}
        />
      </Card>
    </PageShell>
  );
}
