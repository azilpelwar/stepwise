/** FR-44: the build documents linked from the About page's "How Stepwise was built" section. */

export interface BuildDoc {
  path: string;
  label: string;
  /** `${repo}/blob/main/<path>`, or null when no repository URL is configured. */
  href: string | null;
}

const DOCS: { path: string; label: string }[] = [
  { path: 'SPEC.md', label: 'Product specification' },
  { path: 'docs/PLAN.md', label: 'Build plan' },
  { path: 'docs/DECISIONS.md', label: 'Decision log' },
  { path: 'docs/design/prototype-two-sum.html', label: 'Approved design prototype' },
];

const REPORT = { path: 'docs/auto/REPORT.md', label: 'Auto-mode run report' };

/** Only an absolute http(s) URL counts as configured; anything else is treated as unset (file names only). */
export function normalizeRepoUrl(raw: string | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  } catch {
    return null;
  }
  return value.replace(/\/+$/, '');
}

export function buildDocs(repoUrl: string | undefined, hasReport: boolean): BuildDoc[] {
  const base = normalizeRepoUrl(repoUrl);
  const docs = hasReport ? [...DOCS, REPORT] : DOCS;
  return docs.map((d) => ({ ...d, href: base ? `${base}/blob/main/${d.path}` : null }));
}

/** Reads the build-time config (VITE_REPO_URL, VITE_HAS_REPORT from vite.config.ts). */
export function buildDocsFromEnv(): BuildDoc[] {
  return buildDocs(import.meta.env.VITE_REPO_URL, import.meta.env.VITE_HAS_REPORT === 'true');
}
