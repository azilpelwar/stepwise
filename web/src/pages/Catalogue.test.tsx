import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiGet } from '@/api/client';
import { __resetStorageForTests } from '@/lib/storage';
import { renderRoute } from '@/test/render';
import { PATTERNS, PROBLEMS } from '@/test/catalogueFixtures';

vi.mock('@/api/client', async (orig) => ({ ...(await orig<typeof import('@/api/client')>()), apiGet: vi.fn() }));

const mockApi = vi.mocked(apiGet);

function serveCatalogue() {
  mockApi.mockImplementation((path: string) => Promise.resolve((path === '/patterns' ? PATTERNS : PROBLEMS) as never));
}

const search = (router: ReturnType<typeof renderRoute>['router']) => router.state.location.search;

async function loaded() {
  return screen.findByRole('region', { name: 'Arrays & Hashing' });
}

describe('Catalogue', () => {
  beforeEach(() => {
    localStorage.clear();
    __resetStorageForTests();
    serveCatalogue();
  });
  afterEach(() => {
    mockApi.mockReset();
    vi.restoreAllMocks();
  });

  describe('loading', () => {
    it('shows skeleton rows while the API answers', () => {
      mockApi.mockImplementation(() => new Promise(() => {}));
      renderRoute('/');
      expect(screen.getByRole('status', { name: 'Loading problems' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1, name: 'Problems' })).toBeInTheDocument();
    });
  });

  describe('success', () => {
    it('renders the header (FR-3) and calls both endpoints', async () => {
      localStorage.setItem('stepwise.viewed', JSON.stringify(['two-sum', 'not-a-problem']));
      renderRoute('/');
      await loaded();
      expect(screen.getByText('13 interview problems, explained step by step.')).toBeInTheDocument();
      expect(screen.getByTestId('progress')).toHaveTextContent('1 of 3 viewed');
      expect(mockApi).toHaveBeenCalledWith('/patterns', expect.anything());
      expect(mockApi).toHaveBeenCalledWith('/problems', expect.anything());
    });

    it('groups rows per pattern in sortOrder with name and count (FR-5)', async () => {
      renderRoute('/');
      await loaded();
      const sections = screen.getAllByRole('region').filter((r) => r.getAttribute('aria-label') !== 'Filters');
      expect(sections.map((s) => s.getAttribute('aria-label'))).toEqual(['Arrays & Hashing', 'Stacks & Linked Lists']);
      const arrays = sections[0]!;
      expect(within(arrays).getByRole('heading', { level: 2, name: 'Arrays & Hashing' })).toBeInTheDocument();
      expect(arrays).toHaveTextContent('2 problems');
      expect(sections[1]).toHaveTextContent('1 problem');
    });

    it('shows each row with number, title, difficulty, approaches, scenario and a link (FR-5)', async () => {
      renderRoute('/');
      await loaded();
      const link = screen.getByRole('link', { name: /^#1\s*Two Sum/ });
      expect(link).toHaveAttribute('href', '/p/two-sum');
      expect(link).toHaveTextContent('#1');
      expect(link).toHaveTextContent('Easy');
      expect(link).toHaveTextContent('2 approaches');
      expect(link).toHaveTextContent('Spend a gift card exactly');
      expect(screen.getByRole('link', { name: /^#20\s*Valid Parentheses/ })).toHaveTextContent('1 approach');
      expect(screen.getByRole('link', { name: /^#347\s*Top K/ })).toHaveTextContent('Medium');
    });

    it('marks viewed rows with a text cue, not colour alone', async () => {
      localStorage.setItem('stepwise.viewed', '["two-sum"]');
      renderRoute('/');
      await loaded();
      expect(screen.getByRole('link', { name: /^#1\s*Two Sum/ })).toHaveTextContent('Viewed');
      expect(screen.getByRole('link', { name: /^#20\s*Valid Parentheses/ })).toHaveTextContent('Not viewed');
    });

    it('offers "Start with Two Sum" when nothing was opened yet', async () => {
      renderRoute('/');
      await loaded();
      expect(screen.getByRole('link', { name: 'Start with Two Sum' })).toHaveAttribute('href', '/p/two-sum');
      expect(screen.queryByRole('link', { name: 'Continue' })).not.toBeInTheDocument();
    });

    it('offers "Continue" labelled "Last opened: <title>" when lastOpened names a known problem (D-027, D-050)', async () => {
      localStorage.setItem('stepwise.lastOpened', 'valid-parentheses');
      renderRoute('/');
      await loaded();
      const cont = screen.getByRole('link', { name: 'Continue' });
      expect(cont).toHaveAttribute('href', '/p/valid-parentheses');
      expect(cont).toHaveAccessibleDescription('Last opened: Valid Parentheses');
    });

    it('falls back to "Start with Two Sum" when lastOpened is unknown', async () => {
      localStorage.setItem('stepwise.lastOpened', 'no-such-problem');
      renderRoute('/');
      await loaded();
      expect(screen.getByRole('link', { name: 'Start with Two Sum' })).toBeInTheDocument();
    });
  });

  describe('bookmarks (FR-50)', () => {
    it('toggles the slug in stepwise.bookmarks with aria-pressed', async () => {
      renderRoute('/');
      await loaded();
      const btn = screen.getByRole('button', { name: 'Bookmark Two Sum' });
      expect(btn).toHaveAttribute('aria-pressed', 'false');
      await userEvent.click(btn);
      expect(btn).toHaveAttribute('aria-pressed', 'true');
      expect(JSON.parse(localStorage.getItem('stepwise.bookmarks') ?? '[]')).toEqual(['two-sum']);
      await userEvent.click(btn);
      expect(btn).toHaveAttribute('aria-pressed', 'false');
      expect(JSON.parse(localStorage.getItem('stepwise.bookmarks') ?? '[]')).toEqual([]);
    });

    it('feeds the Bookmarked status filter', async () => {
      renderRoute('/?status=bookmarked');
      expect(await screen.findByText('No problems match these filters')).toBeInTheDocument();
      // Bookmark from another tab: the list follows.
      act(() => {
        localStorage.setItem('stepwise.bookmarks', '["valid-parentheses"]');
        window.dispatchEvent(new StorageEvent('storage', { key: 'stepwise.bookmarks' }));
      });
      expect(await screen.findByRole('link', { name: /^#20\s*Valid Parentheses/ })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /^#1\s*Two Sum/ })).not.toBeInTheDocument();
    });
  });

  describe('filters and URL (FR-4)', () => {
    it('searches by title or number and mirrors q in the URL with replace', async () => {
      const { router } = renderRoute('/');
      await loaded();
      const box = screen.getByRole('searchbox', { name: 'Search' });
      expect(box).toHaveAttribute('maxLength', '60');
      await userEvent.type(box, '  two ');
      expect(screen.getByRole('link', { name: /^#1\s*Two Sum/ })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /^#20\s*Valid Parentheses/ })).not.toBeInTheDocument();
      expect(search(router)).toBe('?q=two');
      expect(router.state.historyAction).toBe('REPLACE');

      await userEvent.clear(box);
      await userEvent.type(box, '20');
      expect(screen.getByRole('link', { name: /^#20\s*Valid Parentheses/ })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /^#1\s*Two Sum/ })).not.toBeInTheDocument();
    });

    it('filters by difficulty, pattern and status chips, combined with AND', async () => {
      localStorage.setItem('stepwise.viewed', '["two-sum"]');
      const { router } = renderRoute('/');
      await loaded();

      const difficulty = screen.getByRole('group', { name: 'Difficulty' });
      await userEvent.click(within(difficulty).getByRole('button', { name: 'Easy' }));
      expect(within(difficulty).getByRole('button', { name: 'Easy' })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.queryByRole('link', { name: /^#347\s*Top K/ })).not.toBeInTheDocument();
      expect(search(router)).toBe('?difficulty=easy');

      await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Pattern' }), 'arrays-hashing');
      expect(screen.queryByRole('link', { name: /^#20\s*Valid Parentheses/ })).not.toBeInTheDocument();
      expect(search(router)).toBe('?difficulty=easy&pattern=arrays-hashing');

      const status = screen.getByRole('group', { name: 'Status' });
      await userEvent.click(within(status).getByRole('button', { name: 'Not viewed' }));
      expect(screen.getByText('No problems match these filters')).toBeInTheDocument();
      expect(search(router)).toBe('?difficulty=easy&pattern=arrays-hashing&status=not-viewed');

      await userEvent.click(within(status).getByRole('button', { name: 'Viewed' }));
      expect(screen.getByRole('link', { name: /^#1\s*Two Sum/ })).toBeInTheDocument();

      await userEvent.click(within(difficulty).getByRole('button', { name: 'All' }));
      expect(search(router)).toBe('?pattern=arrays-hashing&status=viewed');
    });

    it('lists only patterns that have problems in the select', async () => {
      renderRoute('/');
      await loaded();
      const options = within(screen.getByRole('combobox', { name: 'Pattern' })).getAllByRole('option');
      expect(options.map((o) => o.textContent)).toEqual(['All patterns', 'Arrays & Hashing', 'Stacks & Linked Lists']);
    });

    it('reads filters from the URL and ignores unknown values', async () => {
      renderRoute('/?q=sum&difficulty=easy&pattern=arrays-hashing&status=all');
      await loaded();
      expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveValue('sum');
      expect(screen.getByRole('link', { name: /^#1\s*Two Sum/ })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /^#347\s*Top K/ })).not.toBeInTheDocument();
    });

    it('keeps the search box in sync when the URL q changes from outside (nav to /, back/forward)', async () => {
      const { router } = renderRoute('/?q=sum');
      await loaded();
      const box = screen.getByRole('searchbox', { name: 'Search' });
      expect(box).toHaveValue('sum');
      await act(() => router.navigate('/'));
      expect(box).toHaveValue('');
      expect(screen.getAllByRole('link', { name: /#\d+/ })).toHaveLength(3);
      await act(() => router.navigate('/?q=20'));
      expect(box).toHaveValue('20');
      expect(screen.getByRole('link', { name: /^#20\s*Valid Parentheses/ })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /^#1\s*Two Sum/ })).not.toBeInTheDocument();
      // Typing still keeps what the user typed (spaces included) while the URL holds the trimmed value.
      await userEvent.type(box, ' ');
      expect(box).toHaveValue('20 ');
      expect(search(router)).toBe('?q=20');
    });

    it('treats unknown difficulty, pattern and status as All', async () => {
      renderRoute('/?difficulty=extreme&pattern=trees&status=done');
      await loaded();
      expect(screen.getAllByRole('link', { name: /#\d+/ })).toHaveLength(3);
      expect(
        within(screen.getByRole('group', { name: 'Difficulty' })).getByRole('button', { name: 'All' }),
      ).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByRole('combobox', { name: 'Pattern' })).toHaveValue('all');
    });
  });

  describe('empty (FR-6)', () => {
    it('shows "No problems match these filters" and "Clear filters" resets everything', async () => {
      const { router } = renderRoute('/?q=zzz&difficulty=hard');
      expect(await screen.findByText('No problems match these filters')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
      expect(await screen.findByRole('link', { name: /^#1\s*Two Sum/ })).toBeInTheDocument();
      expect(search(router)).toBe('');
      expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveValue('');
    });
  });

  describe('error (FR-6, EC-13)', () => {
    it('shows the API message and retries with "Try again"', async () => {
      mockApi.mockImplementation((path: string) =>
        path === '/problems'
          ? Promise.reject(new ApiError(503, 'starting', 'Content is still loading'))
          : Promise.resolve(PATTERNS as never),
      );
      renderRoute('/');
      expect(await screen.findByRole('alert')).toHaveTextContent('Content is still loading');

      serveCatalogue();
      await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
      await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
      expect(await screen.findByRole('link', { name: /^#1\s*Two Sum/ })).toBeInTheDocument();
    });
  });

  describe('without localStorage (FR-51, EC-12)', () => {
    it('renders, bookmarks for the visit, and shows 0 viewed without an error', async () => {
      const boom = () => {
        throw new DOMException('blocked', 'SecurityError');
      };
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(boom);
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(boom);
      renderRoute('/');
      await loaded();
      expect(screen.getByTestId('progress')).toHaveTextContent('0 of 3 viewed');
      expect(screen.getByRole('link', { name: 'Start with Two Sum' })).toBeInTheDocument();
      const btn = screen.getByRole('button', { name: 'Bookmark Two Sum' });
      await userEvent.click(btn);
      expect(btn).toHaveAttribute('aria-pressed', 'true');
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
  });
});
