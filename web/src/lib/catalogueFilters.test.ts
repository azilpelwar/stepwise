import { describe, expect, it } from 'vitest';
import type { Pattern, ProblemListItem } from '@/api/types';
import {
  EMPTY_FILTERS,
  filterProblems,
  groupByPattern,
  hasActiveFilters,
  matchesQuery,
  normalizeQuery,
  parseFilters,
  serializeFilters,
  viewedCount,
} from './catalogueFilters';

const pattern = (slug: string, sortOrder: number): Pattern => ({
  slug,
  name: slug,
  description: '',
  sortOrder,
  problemCount: 1,
});

const problem = (over: Partial<ProblemListItem>): ProblemListItem => ({
  id: 1,
  slug: 'two-sum',
  lcNumber: 1,
  title: 'Two Sum',
  difficulty: 'easy',
  pattern: 'arrays-hashing',
  sortOrder: 1,
  approachCount: 2,
  scenarioTitle: 'Spend a gift card exactly',
  ...over,
});

const twoSum = problem({});
const topK = problem({
  slug: 'top-k-frequent-elements',
  lcNumber: 347,
  title: 'Top K Frequent Elements',
  difficulty: 'medium',
  sortOrder: 2,
});
const lcs = problem({
  slug: 'longest-common-subsequence',
  lcNumber: 1143,
  title: 'Longest Common Subsequence',
  difficulty: 'medium',
  pattern: 'dynamic-programming',
});
const stock = problem({
  slug: 'best-time-to-buy-and-sell-stock',
  lcNumber: 121,
  title: 'Best Time to Buy and Sell Stock',
  pattern: 'two-pointers-window',
});
const all = [twoSum, topK, lcs, stock];

describe('normalizeQuery', () => {
  it('trims and caps at 60 characters', () => {
    expect(normalizeQuery('  two  ')).toBe('two');
    expect(normalizeQuery('x'.repeat(80))).toHaveLength(60);
    expect(normalizeQuery('   ')).toBe('');
  });
});

describe('matchesQuery', () => {
  it('matches titles case-insensitively', () => {
    expect(matchesQuery(twoSum, 'TWO')).toBe(true);
    expect(matchesQuery(twoSum, '  sum ')).toBe(true);
    expect(matchesQuery(twoSum, 'three')).toBe(false);
  });

  it('matches the LeetCode number exactly, with an optional #', () => {
    expect(matchesQuery(topK, '347')).toBe(true);
    expect(matchesQuery(topK, '#347')).toBe(true);
    expect(matchesQuery(topK, '34')).toBe(false);
    expect(matchesQuery(twoSum, '1')).toBe(true);
    expect(matchesQuery(lcs, '1')).toBe(false);
  });

  it('matches everything when empty', () => {
    expect(matchesQuery(twoSum, '')).toBe(true);
  });
});

describe('filterProblems', () => {
  const viewed = new Set(['two-sum', 'gone-problem']);
  const bookmarks = new Set(['top-k-frequent-elements']);

  it('returns every problem with no filters', () => {
    expect(filterProblems(all, EMPTY_FILTERS, viewed, bookmarks)).toEqual(all);
  });

  it('filters by difficulty, pattern and status', () => {
    expect(filterProblems(all, { ...EMPTY_FILTERS, difficulty: 'medium' }, viewed, bookmarks)).toEqual([topK, lcs]);
    expect(filterProblems(all, { ...EMPTY_FILTERS, pattern: 'arrays-hashing' }, viewed, bookmarks)).toEqual([
      twoSum,
      topK,
    ]);
    expect(filterProblems(all, { ...EMPTY_FILTERS, status: 'viewed' }, viewed, bookmarks)).toEqual([twoSum]);
    expect(filterProblems(all, { ...EMPTY_FILTERS, status: 'not-viewed' }, viewed, bookmarks)).toEqual([
      topK,
      lcs,
      stock,
    ]);
    expect(filterProblems(all, { ...EMPTY_FILTERS, status: 'bookmarked' }, viewed, bookmarks)).toEqual([topK]);
  });

  it('combines filters with AND', () => {
    const f = { q: 'o', difficulty: 'medium' as const, pattern: 'arrays-hashing', status: 'bookmarked' as const };
    expect(filterProblems(all, f, viewed, bookmarks)).toEqual([topK]);
    expect(filterProblems(all, { ...f, status: 'viewed' }, viewed, bookmarks)).toEqual([]);
  });
});

describe('parseFilters / serializeFilters (URL mirror)', () => {
  it('reads valid values', () => {
    const f = parseFilters(new URLSearchParams('q=%20Two%20&difficulty=easy&pattern=arrays-hashing&status=not-viewed'));
    expect(f).toEqual({ q: 'Two', difficulty: 'easy', pattern: 'arrays-hashing', status: 'not-viewed' });
  });

  it('ignores unknown values', () => {
    const known = new Set(['arrays-hashing']);
    const f = parseFilters(new URLSearchParams('difficulty=EXTREME&pattern=trees&status=done&x=1'), known);
    expect(f).toEqual(EMPTY_FILTERS);
    expect(parseFilters(new URLSearchParams('pattern=<script>')).pattern).toBeNull();
  });

  it('writes only non-default values, round-trips', () => {
    expect(serializeFilters(EMPTY_FILTERS).toString()).toBe('');
    const f = { q: ' sum ', difficulty: 'hard' as const, pattern: 'graphs', status: 'bookmarked' as const };
    const params = serializeFilters(f);
    expect(params.toString()).toBe('q=sum&difficulty=hard&pattern=graphs&status=bookmarked');
    expect(parseFilters(params)).toEqual({ ...f, q: 'sum' });
  });

  it('knows whether any filter is active', () => {
    expect(hasActiveFilters(EMPTY_FILTERS)).toBe(false);
    expect(hasActiveFilters({ ...EMPTY_FILTERS, q: '   ' })).toBe(false);
    expect(hasActiveFilters({ ...EMPTY_FILTERS, status: 'viewed' })).toBe(true);
  });
});

describe('groupByPattern (FR-5, FR-45)', () => {
  it('orders sections by pattern sortOrder and rows by sortOrder, dropping empty patterns', () => {
    const patterns = [
      pattern('dynamic-programming', 8),
      pattern('arrays-hashing', 1),
      pattern('trees', 5),
      pattern('two-pointers-window', 2),
    ];
    const sections = groupByPattern(patterns, [lcs, topK, twoSum, stock]);
    expect(sections.map((s) => s.pattern.slug)).toEqual([
      'arrays-hashing',
      'two-pointers-window',
      'dynamic-programming',
    ]);
    expect(sections[0]?.problems).toEqual([twoSum, topK]);
  });
});

describe('viewedCount (FR-3)', () => {
  it('counts only viewed slugs that are known problems', () => {
    expect(viewedCount(all, new Set(['two-sum', 'lru-cache', 'deleted']))).toBe(1);
    expect(viewedCount(all, new Set())).toBe(0);
  });
});
