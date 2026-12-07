/**
 * Lazy problem registry: slug → loader, so each problem is its own chunk (NFR-1, D-029). Orchestrator-owned: each
 * problem slice gets one line here.
 */
import type { ProblemModule } from './types';

type Loader = () => Promise<{ default: ProblemModule }>;

export const problemLoaders: Record<string, Loader> = {
  'two-sum': () => import('./two-sum'),
  'valid-parentheses': () => import('./valid-parentheses'),
  'best-time-to-buy-and-sell-stock': () => import('./best-time-to-buy-and-sell-stock'),
  'search-in-rotated-sorted-array': () => import('./search-in-rotated-sorted-array'),
  'reverse-linked-list': () => import('./reverse-linked-list'),
  'climbing-stairs': () => import('./climbing-stairs'),
  'longest-substring-without-repeating-characters': () => import('./longest-substring-without-repeating-characters'),
  'invert-binary-tree': () => import('./invert-binary-tree'),
  'longest-common-subsequence': () => import('./longest-common-subsequence'),
  'merge-intervals': () => import('./merge-intervals'),
  'top-k-frequent-elements': () => import('./top-k-frequent-elements'),
  'number-of-islands': () => import('./number-of-islands'),
  'course-schedule': () => import('./course-schedule'),
};

export function hasProblemModule(slug: string): boolean {
  return Object.hasOwn(problemLoaders, slug);
}

/** Loads the module of `slug`, or null when no module is registered. */
export async function loadProblemModule(slug: string): Promise<ProblemModule | null> {
  const load = Object.hasOwn(problemLoaders, slug) ? problemLoaders[slug] : undefined;
  // FR-14 / EC-21: each explainer keeps 6–20 frames with and without a watchOut itself (edge-cases.test.ts).
  return load ? (await load()).default : null;
}

export type { ProblemModule } from './types';
