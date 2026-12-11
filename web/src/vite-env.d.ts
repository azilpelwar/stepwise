/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** '1' in the GitHub Pages build: read the saved API snapshot (`/api/<path>.json`) instead of a live API (D-055). */
  readonly VITE_STATIC_API?: string;
}
