/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Public repository base URL for the About page's build links (FR-44). Unset or empty: file names only. */
  readonly VITE_REPO_URL?: string;
  /** "true" when docs/auto/REPORT.md existed at build time (set by vite.config.ts). */
  readonly VITE_HAS_REPORT?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
