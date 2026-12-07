import { afterEach, describe, expect, it, vi } from 'vitest';
import { PERF_MARKS, markAfterPaint, markOnce } from './perf';

afterEach(() => {
  performance.clearMarks();
  vi.useRealTimers();
});

describe('perf marks (NFR-1, D-029)', () => {
  it('sets a mark only once per page load', () => {
    markOnce(PERF_MARKS.problemApiResponse);
    markOnce(PERF_MARKS.problemApiResponse);
    expect(performance.getEntriesByName(PERF_MARKS.problemApiResponse, 'mark')).toHaveLength(1);
  });

  it('marks after the next paint, not synchronously', async () => {
    markAfterPaint(PERF_MARKS.problemFirstFrame);
    expect(performance.getEntriesByName(PERF_MARKS.problemFirstFrame, 'mark')).toHaveLength(0);
    await vi.waitFor(() => expect(performance.getEntriesByName(PERF_MARKS.problemFirstFrame, 'mark')).toHaveLength(1));
  });
});
