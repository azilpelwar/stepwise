/**
 * The 13 problems as the e2e suites that cover all of them see them: approaches (key + label, default first in the
 * catalogue order of meta.json) and the largest custom input SPEC.md §9 allows (EC-6, VS-55, NFR-1 "every maximum
 * input"). Each max input sits at the length limits with the widest values, and passes the problem's own validator
 * (the specs check that the app runs it as "Custom" instead of falling back to Example 1).
 */
import type { Page } from '@playwright/test';

export type Approach = { key: string; name: string };
export type ProblemCase = {
  slug: string;
  approaches: Approach[];
  /** §9 limits at their maximum. */
  maxInput: Record<string, unknown>;
};

export const PROBLEMS: ProblemCase[] = [
  {
    slug: 'two-sum',
    approaches: [
      { key: 'brute-force', name: 'Brute force' },
      { key: 'hash-map', name: 'Hash map' },
    ],
    // 12 numbers from −99 to 99, exactly one pair (−99 + 99 = 0).
    maxInput: { nums: [-90, -89, -88, -87, -86, -85, -84, -83, -82, -81, -99, 99], target: 0 },
  },
  {
    slug: 'valid-parentheses',
    approaches: [
      { key: 'remove-pairs', name: 'Remove pairs' },
      { key: 'stack', name: 'Stack' },
    ],
    // 16 characters, nested 7 deep.
    maxInput: { s: '{[({[(())]})]}()' },
  },
  {
    slug: 'best-time-to-buy-and-sell-stock',
    approaches: [
      { key: 'brute-force', name: 'Brute force' },
      { key: 'one-pass', name: 'One pass' },
    ],
    maxInput: { prices: [99, 0, 98, 1, 97, 2, 96, 3, 95, 4, 94, 5] },
  },
  {
    slug: 'search-in-rotated-sorted-array',
    approaches: [
      { key: 'linear-scan', name: 'Linear scan' },
      { key: 'binary-search', name: 'Binary search' },
    ],
    maxInput: { nums: [50, 60, 70, 80, 90, 99, -99, -90, -80, -70, -60, -50], target: -50 },
  },
  {
    slug: 'reverse-linked-list',
    approaches: [
      { key: 'iterative', name: 'Iterative' },
      { key: 'recursive', name: 'Recursive' },
    ],
    maxInput: { head: [99, 98, 97, 96, 95, 94, 93, 92] },
  },
  {
    slug: 'climbing-stairs',
    approaches: [
      { key: 'recursion', name: 'Recursion' },
      { key: 'memo', name: 'Memoization' },
      { key: 'bottom-up', name: 'Bottom-up' },
    ],
    maxInput: { n: 8 },
  },
  {
    slug: 'longest-substring-without-repeating-characters',
    approaches: [
      { key: 'window-set', name: 'Window with a set' },
      { key: 'window-jump', name: 'Window with jumps' },
    ],
    maxInput: { s: 'abcdefghijkl' },
  },
  {
    slug: 'invert-binary-tree',
    approaches: [
      { key: 'recursive-dfs', name: 'Recursive DFS' },
      { key: 'bfs-queue', name: 'Level by level with a queue' },
    ],
    // 15 nodes: a full tree four levels deep.
    maxInput: { root: [50, 25, 75, 12, 37, 62, 87, 6, 18, 31, 43, 56, 68, 81, 99] },
  },
  {
    slug: 'longest-common-subsequence',
    approaches: [
      { key: 'dp-table', name: '2-D table' },
      { key: 'two-row', name: 'Two rows' },
    ],
    maxInput: { text1: 'abcdefgh', text2: 'hbdfaceg' },
  },
  {
    slug: 'merge-intervals',
    approaches: [
      { key: 'sort-and-sweep', name: 'Sort and sweep' },
      { key: 'event-count', name: 'Event count' },
    ],
    maxInput: {
      intervals: [
        [0, 24],
        [1, 3],
        [2, 6],
        [8, 10],
        [15, 18],
        [17, 20],
        [21, 23],
        [22, 24],
      ],
    },
  },
  {
    slug: 'top-k-frequent-elements',
    approaches: [
      { key: 'heap', name: 'Min-heap of size k' },
      { key: 'bucket-sort', name: 'Bucket sort' },
    ],
    // 12 values 0…20; counts 4, 3, 2, 1, 1, 1: no tie at k = 3.
    maxInput: { nums: [20, 20, 20, 20, 19, 19, 19, 18, 18, 17, 10, 0], k: 3 },
  },
  {
    slug: 'number-of-islands',
    approaches: [
      { key: 'dfs-flood', name: 'Depth-first flood fill' },
      { key: 'bfs-flood', name: 'Breadth-first flood fill' },
    ],
    // 8 × 8; one big ring island and single-cell islands.
    maxInput: {
      grid: ['11111111', '10000001', '10101001', '10000001', '10010101', '10000001', '11111111', '00000000'],
    },
  },
  {
    slug: 'course-schedule',
    approaches: [
      { key: 'kahn-bfs', name: "Kahn's BFS" },
      { key: 'dfs-cycle', name: 'DFS cycle check' },
    ],
    // 8 courses, 12 prerequisite pairs (a DAG).
    maxInput: {
      numCourses: 8,
      prerequisites: [
        [1, 0],
        [2, 0],
        [3, 1],
        [3, 2],
        [4, 3],
        [5, 3],
        [6, 4],
        [6, 5],
        [7, 6],
        [7, 0],
        [5, 1],
        [4, 2],
      ],
    },
  },
];

/** base64url JSON, as the app's deep links encode `in=` (web/src/problem/deepLink.ts). */
export function encodeInput(input: Record<string, unknown>): string {
  return Buffer.from(JSON.stringify(input), 'utf8').toString('base64url');
}

/** Stage 2 of `slug` with the given approach and custom input, through a deep link. */
export function solutionUrl(slug: string, approach: string, input?: Record<string, unknown>): string {
  const q = new URLSearchParams({ view: 'solution', approach });
  if (input) q.set('in', encodeInput(input));
  return `/p/${slug}?${q.toString()}`;
}

/** Theme and "explainer already played" before the app boots, so nothing autoplays. */
export async function prepare(page: Page, theme: 'light' | 'dark', slug: string): Promise<void> {
  await page.addInitScript(
    ([t, s]) => {
      localStorage.setItem('theme', t);
      localStorage.setItem('stepwise.explainerPlayed', JSON.stringify([s]));
    },
    [theme, slug] as const,
  );
}
