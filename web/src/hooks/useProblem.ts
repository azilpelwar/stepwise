import { useQuery } from '@tanstack/react-query';
import { ApiError, apiGet } from '@/api/client';
import type { ProblemDetail } from '@/api/types';
import { PERF_MARKS, markOnce } from '@/lib/perf';
import { loadProblemModule } from '@/viz/problems';

export const problemQueryKey = (ref: string) => ['problem', ref] as const;
export const problemModuleQueryKey = (slug: string) => ['problem-module', slug] as const;

/**
 * `GET /api/problems/:ref` (FR-55), `ref` = the problem's id (`/p/4`) or, for old links, its slug (D-057). A 404 is
 * final (EC-1): it is not retried.
 */
export function useProblem(ref: string) {
  return useQuery({
    queryKey: problemQueryKey(ref),
    queryFn: async ({ signal }) => {
      const detail = await apiGet<ProblemDetail>(`/problems/${encodeURIComponent(ref)}`, { signal });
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
export function useProblemModule(slug: string | undefined) {
  return useQuery({
    queryKey: problemModuleQueryKey(slug ?? ''),
    queryFn: () => loadProblemModule(slug ?? ''),
    enabled: slug !== undefined,
    staleTime: Infinity,
    retry: 1,
  });
}
