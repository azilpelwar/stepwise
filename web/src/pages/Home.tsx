import { Alert, Card, PageShell } from '@/components/ui';

/**
 * Placeholder for the Catalogue screen (built by /ui-slice catalogue). It makes no API call: docs/API.md has no
 * route the scaffold could show without inventing one, so it renders a static success state.
 */
export function Home() {
  return (
    <PageShell title="Stepwise" description="Interview problems, explained step by step.">
      <Alert tone="success">The app is running.</Alert>
      <Card>
        <h2 className="text-lg font-medium tracking-tight text-ds-text">Problems</h2>
        <p className="mt-1 text-sm text-ds-muted">The problem catalogue arrives in a later step.</p>
      </Card>
    </PageShell>
  );
}
