import { useQuery } from '@tanstack/react-query';
import { ApiError, apiGet } from '@/api/client';
import type { ProblemDetail } from '@/api/types';
import { PERF_MARKS, markOnce } from '@/lib/perf';
import { loadProblemModule } from '@/viz/problems';

export const problemQueryKey = (slug: string) => ['problem', slug] as const;
export const problemModuleQueryKey = (slug: string) => ['problem-module', slug] as const;

/** `GET /api/problems/:slug` (FR-55). A 404 is final (EC-1): it is not retried. */
export function useProblem(slug: string) {
  return useQuery({
    queryKey: problemQueryKey(slug),
    queryFn: async ({ signal }) => {
      const detail = await apiGet<ProblemDetail>(`/problems/${encodeURIComponent(slug)}`, { signal });
      markOnce(PERF_MARKS.problemApiResponse);
      return detail;
    },
    retry: (count, error) => !(error instanceof ApiError && error.status === 404) && count < 1,
  });
}

/**
 * The problem's tracers, explainer and inputs, as their own lazy chunk (NFR-1). Resolves to null when no module
 * is registered for the slug.
 */
export function useProblemModule(slug: string) {
  return useQuery({
    queryKey: problemModuleQueryKey(slug),
    queryFn: () => loadProblemModule(slug),
    staleTime: Infinity,
    retry: 1,
  });
}
