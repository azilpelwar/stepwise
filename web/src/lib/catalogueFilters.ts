import type { Difficulty, Pattern, ProblemListItem } from '@/api/types';

/** Catalogue filters (FR-4). `null` means "All". */
export interface CatalogueFilters {
  q: string;
  difficulty: Difficulty | null;
  pattern: string | null;
  status: StatusFilter | null;
}

export type StatusFilter = 'not-viewed' | 'viewed' | 'bookmarked';

export const SEARCH_MAX = 60;
export const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard'];
export const STATUSES: StatusFilter[] = ['not-viewed', 'viewed', 'bookmarked'];

export const EMPTY_FILTERS: CatalogueFilters = { q: '', difficulty: null, pattern: null, status: null };

/** Trim and cap a search string (FR-4: 0-60 chars, trimmed). */
export function normalizeQuery(raw: string): string {
  return raw.trim().slice(0, SEARCH_MAX).trim();
}

/**
 * Read filters from the URL query. Unknown values are ignored (treated as All). `knownPatterns` is the set of
 * pattern slugs that have problems; before it is known, any syntactically valid pattern value is kept.
 */
export function parseFilters(params: URLSearchParams, knownPatterns?: ReadonlySet<string>): CatalogueFilters {
  const difficulty = params.get('difficulty');
  const pattern = params.get('pattern');
  const status = params.get('status');
  return {
    q: normalizeQuery(params.get('q') ?? ''),
    difficulty: DIFFICULTIES.includes(difficulty as Difficulty) ? (difficulty as Difficulty) : null,
    pattern:
      pattern && /^[a-z0-9-]{1,80}$/.test(pattern) && (!knownPatterns || knownPatterns.has(pattern)) ? pattern : null,
    status: STATUSES.includes(status as StatusFilter) ? (status as StatusFilter) : null,
  };
}

/** Write filters as a URL query: only the non-default ones, in the order `q, difficulty, pattern, status`. */
export function serializeFilters(filters: CatalogueFilters): URLSearchParams {
  const params = new URLSearchParams();
  const q = normalizeQuery(filters.q);
  if (q) params.set('q', q);
  if (filters.difficulty) params.set('difficulty', filters.difficulty);
  if (filters.pattern) params.set('pattern', filters.pattern);
  if (filters.status) params.set('status', filters.status);
  return params;
}

export function hasActiveFilters(filters: CatalogueFilters): boolean {
  return Boolean(normalizeQuery(filters.q) || filters.difficulty || filters.pattern || filters.status);
}

/**
 * Search matches the title (case-insensitive substring) or the LeetCode number (exact, an optional leading "#").
 * An empty query matches everything.
 */
export function matchesQuery(problem: ProblemListItem, rawQuery: string): boolean {
  const q = normalizeQuery(rawQuery).toLowerCase();
  if (!q) return true;
  if (problem.title.toLowerCase().includes(q)) return true;
  const num = q.startsWith('#') ? q.slice(1).trim() : q;
  return /^\d+$/.test(num) && Number(num) === problem.lcNumber;
}

/** All filters combined with AND (FR-4). */
export function filterProblems(
  problems: readonly ProblemListItem[],
  filters: CatalogueFilters,
  viewed: ReadonlySet<string>,
  bookmarks: ReadonlySet<string>,
): ProblemListItem[] {
  return problems.filter((p) => {
    if (!matchesQuery(p, filters.q)) return false;
    if (filters.difficulty && p.difficulty !== filters.difficulty) return false;
    if (filters.pattern && p.pattern !== filters.pattern) return false;
    if (filters.status === 'viewed' && !viewed.has(p.slug)) return false;
    if (filters.status === 'not-viewed' && viewed.has(p.slug)) return false;
    if (filters.status === 'bookmarked' && !bookmarks.has(p.slug)) return false;
    return true;
  });
}

export interface PatternSection {
  pattern: Pattern;
  problems: ProblemListItem[];
}

/**
 * Group problems into one section per pattern, in pattern sortOrder, problems by sortOrder then lcNumber (FR-45).
 * Patterns with no matching problems are left out.
 */
export function groupByPattern(patterns: readonly Pattern[], problems: readonly ProblemListItem[]): PatternSection[] {
  return [...patterns]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((pattern) => ({
      pattern,
      problems: problems
        .filter((p) => p.pattern === pattern.slug)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.lcNumber - b.lcNumber),
    }))
    .filter((s) => s.problems.length > 0);
}

/** "N of M viewed": only slugs that name a known problem count (FR-3). */
export function viewedCount(problems: readonly ProblemListItem[], viewed: ReadonlySet<string>): number {
  return problems.filter((p) => viewed.has(p.slug)).length;
}
