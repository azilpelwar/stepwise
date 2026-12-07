import { useQuery } from '@tanstack/react-query';
import { apiGet } from '@/api/client';
import type { Pattern, ProblemListItem } from '@/api/types';

export const patternsQueryKey = ['patterns'] as const;
export const problemsQueryKey = ['problems'] as const;

/** `GET /api/patterns` (FR-53): patterns that have problems, in sortOrder. */
export function usePatterns() {
  return useQuery({
    queryKey: patternsQueryKey,
    queryFn: ({ signal }) => apiGet<Pattern[]>('/patterns', { signal }),
  });
}

/** `GET /api/problems` (FR-54). */
export function useProblems() {
  return useQuery({
    queryKey: problemsQueryKey,
    queryFn: ({ signal }) => apiGet<ProblemListItem[]>('/problems', { signal }),
  });
}

/** Both catalogue calls as one state: loading until both arrive, error if either fails. */
export function useCatalog() {
  const patterns = usePatterns();
  const problems = useProblems();
  const error = patterns.error ?? problems.error ?? null;
  return {
    patterns: patterns.data,
    problems: problems.data,
    isLoading: !error && (patterns.isPending || problems.isPending),
    error,
    isRefetching: patterns.isFetching || problems.isFetching,
    refetch: () => {
      void patterns.refetch();
      void problems.refetch();
    },
  };
}
