import { useEffect, useId, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { Difficulty, Pattern, ProblemListItem } from '@/api/types';
import {
  Alert,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Icon,
  Input,
  PageShell,
  Select,
  Skeleton,
  StatusDot,
} from '@/components/ui';
import { ChipGroup } from '@/components/ui/ChipGroup';
import { LinkButton } from '@/components/ui/LinkButton';
import { useCatalog } from '@/hooks/useCatalog';
import { useStoredSet, useStoredString } from '@/hooks/useStoredSet';
import {
  EMPTY_FILTERS,
  SEARCH_MAX,
  filterProblems,
  groupByPattern,
  hasActiveFilters,
  normalizeQuery,
  parseFilters,
  serializeFilters,
  viewedCount,
  type CatalogueFilters,
  type StatusFilter,
} from '@/lib/catalogueFilters';
import { PERF_MARKS, markAfterPaint } from '@/lib/perf';
import { STORAGE_KEYS } from '@/lib/storage';

const FIRST_PROBLEM = { slug: 'two-sum', title: 'Two Sum' };

const DIFFICULTY_OPTIONS: { value: Difficulty | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'easy', label: 'Easy' },
  { value: 'medium', label: 'Medium' },
  { value: 'hard', label: 'Hard' },
];

const STATUS_OPTIONS: { value: StatusFilter | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'not-viewed', label: 'Not viewed' },
  { value: 'viewed', label: 'Viewed' },
  { value: 'bookmarked', label: 'Bookmarked' },
];

const DIFFICULTY_LABEL: Record<Difficulty, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
const DIFFICULTY_TONE = { easy: 'success', medium: 'accent', hard: 'danger' } as const;

/** `stepwise.lastOpened` holds one slug (raw; a JSON-quoted string is accepted too). */
function readSlug(raw: string | null): string | null {
  if (!raw) return null;
  if (raw.startsWith('"')) {
    try {
      const v: unknown = JSON.parse(raw);
      return typeof v === 'string' ? v : null;
    } catch {
      return null;
    }
  }
  return raw;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Catalogue (`/`): FR-3 to FR-6, FR-45, FR-50. */
export function Catalogue() {
  const { patterns, problems, isLoading, error, isRefetching, refetch } = useCatalog();
  // NFR-1 (D-029): the list is rendered and its links and filters respond.
  const listReady = !isLoading && !error && !!problems;
  useEffect(() => {
    if (listReady) markAfterPaint(PERF_MARKS.catalogueInteractive);
  }, [listReady]);
  const viewed = useStoredSet(STORAGE_KEYS.viewed);
  const bookmarks = useStoredSet(STORAGE_KEYS.bookmarks);
  const lastOpenedSlug = readSlug(useStoredString(STORAGE_KEYS.lastOpened));

  const [searchParams, setSearchParams] = useSearchParams();
  const knownPatterns = useMemo(() => (patterns ? new Set(patterns.map((p) => p.slug)) : undefined), [patterns]);
  const filters = parseFilters(searchParams, knownPatterns);
  const [query, setQuery] = useState(() => (searchParams.get('q') ?? '').slice(0, SEARCH_MAX));
  // Keep the box in step with the URL when `q` changes from outside (back/forward, nav to `/`). Typing writes the
  // normalized value to the URL, so the box is only reset when it no longer maps to the URL's `q`.
  const [syncedQ, setSyncedQ] = useState(filters.q);
  if (filters.q !== syncedQ) {
    setSyncedQ(filters.q);
    if (normalizeQuery(query) !== filters.q) setQuery(filters.q);
  }

  const update = (patch: Partial<CatalogueFilters>) => {
    setSearchParams(serializeFilters({ ...filters, ...patch }), { replace: true });
  };
  const clearFilters = () => {
    setQuery('');
    setSearchParams(serializeFilters(EMPTY_FILTERS), { replace: true });
  };

  const lastOpened = problems?.find((p) => p.slug === lastOpenedSlug);
  const total = problems?.length ?? 0;
  const visible = problems ? filterProblems(problems, filters, viewed.items, bookmarks.items) : [];
  const sections = patterns && problems ? groupByPattern(patterns, visible) : [];
  const continueHintId = useId();

  const actions = isLoading ? (
    <Skeleton className="h-11 w-44 rounded-ds" />
  ) : lastOpened ? (
    <>
      <span id={continueHintId} className="text-sm text-ds-muted">
        Last opened: <span className="font-medium text-ds-text">{lastOpened.title}</span>
      </span>
      <LinkButton to={`/p/${lastOpened.slug}`} aria-describedby={continueHintId}>
        Continue
      </LinkButton>
    </>
  ) : (
    <LinkButton to={`/p/${FIRST_PROBLEM.slug}`}>Start with {FIRST_PROBLEM.title}</LinkButton>
  );

  return (
    <PageShell
      title="Problems"
      description={
        <>
          13 interview problems, explained step by step.
          <span className="mt-1 block text-[13px] font-medium text-ds-muted" data-testid="progress">
            {problems ? (
              `${viewedCount(problems, viewed.items)} of ${total} viewed`
            ) : (
              <span className="ds-shimmer inline-block h-3.5 w-24 rounded bg-ds-border" aria-hidden="true" />
            )}
          </span>
        </>
      }
      actions={actions}
    >
      <section
        aria-label="Filters"
        className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,16rem)] lg:flex lg:flex-wrap lg:items-start lg:gap-x-5 lg:gap-y-4 xl:flex-nowrap"
      >
        <div className="lg:w-56 lg:shrink-0">
          <Input
            label="Search"
            type="search"
            placeholder="Title or number"
            maxLength={SEARCH_MAX}
            value={query}
            onChange={(e) => {
              const next = e.target.value.slice(0, SEARCH_MAX);
              setQuery(next);
              update({ q: next });
            }}
          />
        </div>
        <div className="lg:w-48 lg:shrink-0">
          <Select
            label="Pattern"
            value={filters.pattern ?? 'all'}
            onChange={(e) => update({ pattern: e.target.value === 'all' ? null : e.target.value })}
            options={[
              { value: 'all', label: 'All patterns' },
              ...(patterns ?? []).map((p) => ({ value: p.slug, label: p.name })),
            ]}
          />
        </div>
        <ChipGroup
          label="Difficulty"
          options={DIFFICULTY_OPTIONS}
          value={filters.difficulty ?? 'all'}
          onChange={(v) => update({ difficulty: v === 'all' ? null : v })}
        />
        <ChipGroup
          label="Status"
          options={STATUS_OPTIONS}
          value={filters.status ?? 'all'}
          onChange={(v) => update({ status: v === 'all' ? null : v })}
        />
      </section>

      {error ? (
        <Alert
          tone="error"
          action={
            <Button variant="secondary" size="sm" loading={isRefetching} onClick={refetch}>
              Try again
            </Button>
          }
        >
          {error.message}
        </Alert>
      ) : isLoading ? (
        <CatalogueSkeleton />
      ) : sections.length === 0 ? (
        <Card flush>
          {total === 0 && !hasActiveFilters(filters) ? (
            <EmptyState title="No problems yet" description="Problems appear here once content is loaded." />
          ) : (
            <EmptyState
              icon="search"
              title="No problems match these filters"
              description="Try a different search, or clear the filters to see every problem."
              action={
                <Button variant="secondary" onClick={clearFilters}>
                  Clear filters
                </Button>
              }
            />
          )}
        </Card>
      ) : (
        sections.map((s) => (
          <PatternCard
            key={s.pattern.slug}
            pattern={s.pattern}
            problems={s.problems}
            viewed={viewed.items}
            bookmarks={bookmarks.items}
            onToggleBookmark={bookmarks.toggle}
          />
        ))
      )}
    </PageShell>
  );
}

function PatternCard({
  pattern,
  problems,
  viewed,
  bookmarks,
  onToggleBookmark,
}: {
  pattern: Pattern;
  problems: ProblemListItem[];
  viewed: ReadonlySet<string>;
  bookmarks: ReadonlySet<string>;
  onToggleBookmark: (slug: string) => void;
}) {
  return (
    <Card flush className="overflow-hidden">
      <section aria-label={pattern.name}>
        <CardHeader
          title={pattern.name}
          actions={
            <span className="text-[13px] font-medium text-ds-muted">
              {plural(problems.length, 'problem', 'problems')}
            </span>
          }
        />
        <ul className="divide-y divide-ds-border">
          {problems.map((p) => (
            <ProblemRow
              key={p.slug}
              problem={p}
              isViewed={viewed.has(p.slug)}
              isBookmarked={bookmarks.has(p.slug)}
              onToggleBookmark={() => onToggleBookmark(p.slug)}
            />
          ))}
        </ul>
      </section>
    </Card>
  );
}

function ProblemRow({
  problem,
  isViewed,
  isBookmarked,
  onToggleBookmark,
}: {
  problem: ProblemListItem;
  isViewed: boolean;
  isBookmarked: boolean;
  onToggleBookmark: () => void;
}) {
  return (
    <li className="flex items-center gap-2 px-3 py-1.5 transition-colors duration-200 hover:bg-ds-canvas sm:px-4">
      <Link
        to={`/p/${problem.slug}`}
        className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1.5 rounded-ds px-2 py-2"
      >
        <span className="w-10 shrink-0 text-sm text-ds-muted tabular-nums">#{problem.lcNumber}</span>
        <span className="min-w-0 flex-1 basis-40">
          <span className="block text-[15px] font-medium text-ds-text">{problem.title}</span>
          <span className="block truncate text-sm text-ds-muted">{problem.scenarioTitle}</span>
        </span>
        <span className="flex basis-full flex-wrap items-center gap-x-4 gap-y-1 pl-14 sm:basis-auto sm:pl-0">
          <span className="w-20">
            <StatusDot tone={DIFFICULTY_TONE[problem.difficulty]} label={DIFFICULTY_LABEL[problem.difficulty]} />
          </span>
          <span className="w-24 text-[13px] text-ds-muted tabular-nums">
            {plural(problem.approachCount, 'approach', 'approaches')}
          </span>
          <span className="w-20 text-[13px] text-ds-muted">
            {isViewed ? (
              <span className="inline-flex items-center gap-1 font-medium text-ds-text">
                <Icon name="check" size={16} />
                Viewed
              </span>
            ) : (
              <span className="sr-only">Not viewed</span>
            )}
          </span>
        </span>
      </Link>
      <button
        type="button"
        aria-pressed={isBookmarked}
        aria-label={`Bookmark ${problem.title}`}
        onClick={onToggleBookmark}
        className={`shrink-0 rounded-ds border p-2 transition-colors duration-200 ${
          isBookmarked
            ? 'border-ds-accent-border bg-ds-accent-soft text-ds-accent-text'
            : 'border-transparent text-ds-muted hover:bg-ds-card hover:text-ds-text'
        }`}
      >
        <Icon name="bookmark" size={20} />
      </button>
    </li>
  );
}

function CatalogueSkeleton() {
  return (
    <Card flush>
      <div role="status" aria-label="Loading problems">
        <div className="border-b border-ds-border px-6 py-4">
          <Skeleton className="h-5 w-40" />
        </div>
        <div className="divide-y divide-ds-border">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="flex items-center gap-4 px-5 py-3.5">
              <Skeleton className="h-4 w-8" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-1/3" />
                <Skeleton className="h-3 w-1/2" />
              </div>
              <Skeleton className="hidden h-3 w-16 sm:block" />
              <Skeleton className="h-8 w-8 rounded-ds" />
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}
