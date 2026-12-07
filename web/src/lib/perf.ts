/**
 * Performance marks for NFR-1 (D-029): `catalogue:interactive`, `problem:api-response`, `problem:first-frame`.
 * Each mark is set once per page load, so the e2e perf test reads them from a cold load with
 * `performance.getEntriesByName`. No-ops where the Performance API is missing.
 */
export const PERF_MARKS = {
  catalogueInteractive: 'catalogue:interactive',
  problemApiResponse: 'problem:api-response',
  problemFirstFrame: 'problem:first-frame',
} as const;

export function markOnce(name: string): void {
  if (typeof performance === 'undefined' || typeof performance.mark !== 'function') return;
  if (performance.getEntriesByName(name, 'mark').length > 0) return;
  performance.mark(name);
}

/** Marks `name` after the next paint: rAF runs before the frame is painted, the task queued from it runs after. */
export function markAfterPaint(name: string): void {
  if (typeof requestAnimationFrame !== 'function') {
    markOnce(name);
    return;
  }
  requestAnimationFrame(() => setTimeout(() => markOnce(name), 0));
}
