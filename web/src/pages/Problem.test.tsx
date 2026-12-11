import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiGet } from '@/api/client';
import { __resetStorageForTests } from '@/lib/storage';
import { encodeInput } from '@/problem/deepLink';
import { renderRoute } from '@/test/render';
import { TWO_SUM } from '@/test/problemFixtures';
import twoSum from '@/viz/problems/two-sum';

vi.mock('@/api/client', async (orig) => ({ ...(await orig<typeof import('@/api/client')>()), apiGet: vi.fn() }));

function serve(detail: unknown = TWO_SUM) {
  vi.mocked(apiGet).mockImplementation((path: string) =>
    path === '/problems/1' || path === '/problems/two-sum'
      ? Promise.resolve(detail as never)
      : Promise.reject(new ApiError(404, 'not_found', 'Problem not found')),
  );
}

async function open(path = '/p/1') {
  const r = renderRoute(path);
  await screen.findByRole('heading', { level: 1, name: /Two Sum/ });
  return r;
}

const readout = () => screen.getAllByTestId('readout')[0]!.textContent;
const search = (r: Awaited<ReturnType<typeof open>>) => new URLSearchParams(r.router.state.location.search);

beforeEach(() => {
  localStorage.clear();
  __resetStorageForTests();
  // Seen once already: no explainer autoplay unless a test asks for it.
  localStorage.setItem('stepwise.explainerPlayed', '["two-sum"]');
  serve();
});
afterEach(() => {
  vi.mocked(apiGet).mockReset();
  vi.restoreAllMocks();
});

describe('Problem screen: states', () => {
  it('shows a Stage 1 shaped skeleton while loading', () => {
    vi.mocked(apiGet).mockReturnValue(new Promise(() => {}));
    renderRoute('/p/1');
    expect(screen.getByRole('status', { name: 'Loading problem' })).toBeInTheDocument();
  });

  it('moves an old slug link to /p/<id>, keeping the deep-link params (D-057)', async () => {
    // The slug load, the redirect and the id load each take a turn, so wait on the address, then the page.
    const r = renderRoute('/p/two-sum?view=solution&lang=typescript');
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/p/1'), { timeout: 5000 });
    await screen.findByRole('heading', { level: 1, name: /Two Sum/ }, { timeout: 5000 });
    expect(search(r).get('view')).toBe('solution');
    expect(search(r).get('lang')).toBe('typescript');
  });

  it('shows the not-found view for an unknown id', async () => {
    renderRoute('/p/999');
    expect(await screen.findByRole('heading', { name: 'Problem not found' })).toBeInTheDocument();
  });

  it('shows the not-found view for an unknown slug (EC-1)', async () => {
    renderRoute('/p/no-such-problem');
    expect(await screen.findByRole('heading', { name: 'Problem not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to all problems' })).toHaveAttribute('href', '/');
  });

  it('shows the API message and retries with "Try again" (EC-13)', async () => {
    // One automatic retry, then the error shows.
    vi.mocked(apiGet)
      .mockRejectedValueOnce(new ApiError(0, 'network_error', 'Could not reach the server.'))
      .mockRejectedValueOnce(new ApiError(0, 'network_error', 'Could not reach the server.'));
    renderRoute('/p/1');
    expect(await screen.findByRole('alert', {}, { timeout: 3000 })).toHaveTextContent('Could not reach the server.');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { level: 1, name: /Two Sum/ })).toBeInTheDocument();
  });
});

describe('Problem screen: Stage 1', () => {
  it('renders the header, problem card, explainer and the locked card with no code in the DOM (FR-7..FR-17, AC-8)', async () => {
    const { container } = await open();
    expect(screen.getByText('Easy')).toBeInTheDocument();
    expect(screen.getByText('Arrays & Hashing')).toBeInTheDocument();
    const lc = screen.getByRole('link', { name: /Open on LeetCode/ });
    expect(lc).toHaveAttribute('href', 'https://leetcode.com/problems/two-sum/');
    expect(lc).toHaveAttribute('rel', 'noopener noreferrer');
    expect(lc).toHaveAttribute('target', '_blank');
    expect(screen.getByRole('button', { name: /Solution/ })).toBeDisabled();
    expect(screen.getByText('Hidden')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Approach' })).toBeNull();

    expect(screen.getByRole('list', { name: 'Input and output' }).children).toHaveLength(3);
    expect(screen.getAllByRole('button', { pressed: true }).some((b) => b.textContent?.includes('Example 1'))).toBe(
      true,
    );
    expect(screen.getByTestId('example-1')).toHaveTextContent('nums = [3, 8, 11, 5], target = 13 → [1, 3]');
    expect(screen.getByTestId('example-1')).toHaveTextContent('Spend a gift card exactly');
    expect(screen.getByTestId('example-3')).toHaveTextContent('Edge: duplicate values');
    // Mini preview: the answer cells are `found`.
    expect(screen.getByTestId('example-1').querySelectorAll('[data-found="true"]')).toHaveLength(2);

    expect(screen.getByRole('heading', { name: 'See the problem' })).toBeInTheDocument();
    expect(screen.getByText('Real world')).toBeInTheDocument();
    expect(screen.getByText('Notebook')).toBeInTheDocument();
    expect(readout()).toBe('Step 1 of 6');
    expect(screen.getByRole('img', { name: /nums holds the item prices/ })).toBeInTheDocument();
    for (const label of ['Input', 'Goal', 'Answer', 'Watch out'])
      expect(screen.getByRole('button', { name: `Jump to ${label}` })).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Speed' })).toBeNull();

    expect(screen.getByRole('heading', { name: 'Solution hidden' })).toBeInTheDocument();
    expect(screen.getByTestId('code-skeleton')).toBeInTheDocument();
    expect(screen.queryByRole('tab')).toBeNull();
    expect(container.textContent).not.toMatch(/seen = |enumerate|twoSum/);
    expect(localStorage.getItem('stepwise.lastOpened')).toBe('two-sum');
  });

  it('"Show a hint" replaces itself with the hint (FR-18)', async () => {
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Show a hint' }));
    expect(screen.getByTestId('hint')).toHaveTextContent(TWO_SUM.hint);
    expect(screen.queryByRole('button', { name: 'Show a hint' })).toBeNull();
  });

  it('an IO row highlights the matching explainer element (FR-9)', async () => {
    await open();
    const row = screen.getByRole('list', { name: 'Input and output' }).querySelector('[data-io-row="target"]')!;
    fireEvent.focus(row);
    expect(screen.getByTestId('target-badge')).toHaveAttribute('data-emphasized', 'true');
    fireEvent.blur(row);
    expect(screen.getByTestId('target-badge')).not.toHaveAttribute('data-emphasized');
  });

  it('clicking an example card loads it into the explainer (FR-11) and the URL follows (FR-49)', async () => {
    const r = await open();
    await userEvent.click(screen.getByTestId('example-2'));
    expect(screen.getByTestId('example-2')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Explain a balance change', { selector: '.viz-t' })).toBeInTheDocument();
    await waitFor(() => expect(search(r).get('ex')).toBe('2'));
    expect(search(r).get('view')).toBe('problem');
  });

  it('keyboard: → steps, Shift+→ next chapter, End/Home jump, Space plays (FR-24..FR-27)', async () => {
    await open();
    await userEvent.keyboard('{ArrowRight}');
    expect(readout()).toBe('Step 2 of 6');
    await userEvent.keyboard('{Shift>}{ArrowRight}{/Shift}');
    expect(readout()).toBe('Step 3 of 6');
    await userEvent.keyboard('{End}');
    expect(readout()).toBe('Step 6 of 6');
    expect(screen.getByTestId('play')).toHaveTextContent('Replay');
    await userEvent.keyboard('{Home}');
    expect(readout()).toBe('Step 1 of 6');
    (document.activeElement as HTMLElement | null)?.blur();
    await userEvent.keyboard(' ');
    expect(screen.getByTestId('play')).toHaveTextContent('Pause');
    await userEvent.keyboard(' ');
    expect(screen.getByTestId('play')).toHaveTextContent('Play');
  });

  it('the explainer autoplays once per problem per browser after 400 ms (FR-16)', async () => {
    localStorage.removeItem('stepwise.explainerPlayed');
    __resetStorageForTests();
    await open();
    expect(screen.getByTestId('play')).toHaveTextContent('Play');
    await waitFor(() => expect(screen.getByTestId('play')).toHaveTextContent('Pause'), { timeout: 1500 });
    expect(localStorage.getItem('stepwise.explainerPlayed')).toBe('["two-sum"]');
  });

  it('autoplay pauses when the tab is hidden and stays paused (EC-10)', async () => {
    await open();
    await userEvent.click(screen.getByTestId('play'));
    expect(screen.getByTestId('play')).toHaveTextContent('Pause');
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(screen.getByTestId('play')).toHaveTextContent('Play');
  });
});

describe('Problem screen: reveal and Stage 2', () => {
  async function reveal() {
    await userEvent.click(screen.getByRole('button', { name: 'Reveal solution' }));
    await screen.findByRole('tab', { name: 'Python' });
  }

  it('reveal opens Stage 2 at frame 0, focuses the Solution heading and announces it (FR-18, VS-35)', async () => {
    const r = await open();
    await reveal();
    expect(screen.getByRole('heading', { name: 'Solution' })).toHaveFocus();
    expect(screen.getByTestId('announce')).toHaveTextContent('Solution revealed');
    expect(localStorage.getItem('stepwise.revealed')).toBe('["two-sum"]');
    expect(readout()).toMatch(/^Step 1 of \d+$/);
    expect(screen.getByRole('heading', { name: 'Watch the solution' })).toBeInTheDocument();
    expect(screen.getByTestId('problem-bar')).toHaveTextContent(
      'Example 1 (Spend a gift card exactly) · nums = [3, 8, 11, 5], target = 13 → [1, 3]',
    );
    expect(screen.getByTestId('insight')).toHaveTextContent(TWO_SUM.approaches[1]!.insight);
    expect(screen.getByRole('group', { name: 'Approach' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hash map' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('tab', { name: 'Python' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('combobox', { name: 'Speed' })).toHaveValue('1');
    expect(screen.getByRole('table')).toHaveTextContent('optimal');
    expect(screen.getByRole('button', { name: /Solution/ })).toBeEnabled();
    await waitFor(() => expect(search(r).get('view')).toBe('solution'));
  });

  it('header has two rows: the title with its chips, then the stages beside the approach switch and actions (FR-7)', async () => {
    await open();
    await reveal();
    const h1 = screen.getByRole('heading', { level: 1, name: /Two Sum/ });
    const titleRow = h1.parentElement!;
    // Nothing interactive shares the title row.
    expect(within(titleRow).queryAllByRole('button')).toEqual([]);
    expect(within(titleRow).queryAllByRole('link')).toEqual([]);
    const stages = screen.getByRole('navigation', { name: 'Stages' });
    const second = stages.parentElement!;
    expect(second).toBe(titleRow.nextElementSibling);
    expect(within(second).getByRole('group', { name: 'Approach' })).toBeInTheDocument();
    for (const name of ['Bookmark', 'Copy link'])
      expect(within(second).getByRole('button', { name })).toBeInTheDocument();
    expect(within(second).getByRole('link', { name: /Open on LeetCode/ })).toBeInTheDocument();
  });

  it('code highlight follows the step; language switch keeps the frame and persists (FR-36..FR-38, EC-3)', async () => {
    await open();
    await reveal();
    await userEvent.keyboard('{ArrowRight}{ArrowRight}');
    const step = readout();
    const code = screen.getByTestId('code');
    expect(code.querySelector('[data-current="true"]')).toHaveTextContent('need = target - num');
    expect(code.querySelector('[data-prev="true"]')).toHaveTextContent('for i, num in enumerate(nums):');
    await userEvent.click(screen.getByRole('tab', { name: 'JavaScript' }));
    expect(readout()).toBe(step);
    expect(screen.getByTestId('code').querySelector('[data-current="true"]')).toHaveTextContent(
      'const need = target - num;',
    );
    expect(localStorage.getItem('stepwise.lang')).toBe('javascript');
  });

  it('Variables mark changed values (FR-39)', async () => {
    await open();
    await reveal();
    await userEvent.keyboard('{ArrowRight}');
    const vars = within(screen.getByTestId('variables'));
    expect(vars.getAllByText('(changed)').length).toBeGreaterThan(0);
  });

  it('the counter has a generic "operations" title and the approach’s own label (VS-27, D-040)', async () => {
    await open();
    await reveal();
    expect(screen.getByText('operations')).toBeInTheDocument();
    expect(screen.queryByText('comparisons')).not.toBeInTheDocument();
    expect(screen.getByText('lookups in seen')).toBeInTheDocument();
  });

  it('switching approach resets to frame 0 paused; brute force ends on the comparison bars (FR-23, EC-4)', async () => {
    await open();
    await reveal();
    await userEvent.keyboard('{ArrowRight}{ArrowRight}');
    await userEvent.click(screen.getByRole('button', { name: 'Brute force' }));
    expect(readout()).toMatch(/^Step 1 of/);
    expect(screen.getByTestId('play')).toHaveTextContent('Play');
    await userEvent.keyboard('{End}');
    expect(screen.getByTestId('comparison-bars')).toHaveAccessibleName('Same answer, more work');
    expect(screen.getByTestId('comparison-bars')).toHaveTextContent('Brute force · 5 checks');
    expect(screen.getByTestId('narration')).toHaveTextContent('Same answer, more work');
    // Only the default approach marks the problem viewed (FR-35).
    expect(localStorage.getItem('stepwise.viewed')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Hash map' }));
    await userEvent.keyboard('{End}');
    expect(localStorage.getItem('stepwise.viewed')).toBe('["two-sum"]');
  });

  it('speed persists (FR-34)', async () => {
    await open();
    await reveal();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Speed' }), '2');
    expect(localStorage.getItem('stepwise.speed')).toBe('2');
  });

  it('Hide solution returns to Stage 1 on the explainer’s last frame; the hint stays (FR-19, EC-19, EC-22)', async () => {
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Show a hint' }));
    await reveal();
    await userEvent.click(screen.getByTestId('play'));
    await userEvent.click(screen.getByRole('button', { name: 'Hide solution' }));
    await screen.findByRole('heading', { name: 'Solution hidden' });
    expect(readout()).toBe('Step 6 of 6');
    expect(screen.getByTestId('play')).toHaveTextContent('Replay');
    expect(screen.getByTestId('hint')).toBeInTheDocument();
    expect(localStorage.getItem('stepwise.revealed')).toBe('[]');
    expect(screen.queryByRole('tab')).toBeNull();
  });

  it('the example chosen in Stage 1 carries into Stage 2 and back (EC-20)', async () => {
    await open();
    await userEvent.click(screen.getByTestId('example-3'));
    await reveal();
    expect(screen.getByTestId('problem-bar')).toHaveTextContent('Edge: duplicate values');
    const inputPanel = within(screen.getByTestId('input-panel'));
    expect(inputPanel.getByRole('button', { name: 'Edge: duplicate values' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(inputPanel.getByRole('button', { name: 'Example 2' }));
    await userEvent.click(screen.getByRole('button', { name: 'Hide solution' }));
    await screen.findByRole('heading', { name: 'Solution hidden' });
    expect(screen.getByTestId('example-2')).toHaveAttribute('aria-pressed', 'true');
  });

  it('"Show problem" expands the full problem card in place', async () => {
    await open();
    await reveal();
    const btn = screen.getByRole('button', { name: 'Show problem' });
    await userEvent.click(btn);
    expect(screen.getByRole('button', { name: 'Hide problem' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('problem-card')).toBeInTheDocument();
  });
});

describe('Problem screen: custom input (FR-40, FR-41, EC-8, EC-9, EC-23)', () => {
  it('shows field errors and does not run invalid input', async () => {
    await open('/p/1?view=solution');
    const panel = within(screen.getByTestId('input-panel'));
    await userEvent.click(panel.getByRole('button', { name: 'Custom' }));
    const nums = panel.getByLabelText('nums');
    await userEvent.clear(nums);
    await userEvent.type(nums, '1, 2, x');
    await userEvent.click(panel.getByRole('button', { name: 'Run' }));
    expect(panel.getByRole('alert')).toHaveTextContent('Use whole numbers separated by commas.');
    expect(nums).toHaveAttribute('aria-invalid', 'true');
    await userEvent.clear(nums);
    await userEvent.type(nums, '1, 2, 3, 4');
    const target = panel.getByLabelText('target');
    await userEvent.clear(target);
    await userEvent.type(target, '5');
    await userEvent.click(panel.getByRole('button', { name: 'Run' }));
    expect(panel.getByRole('alert')).toHaveTextContent('Input must have exactly one pair that adds up to the target');
    expect(screen.getByTestId('problem-bar')).toHaveTextContent('Example 1');
  });

  it('runs a valid input without a scenario or names, and puts it in the URL', async () => {
    const r = await open('/p/1?view=solution');
    const panel = within(screen.getByTestId('input-panel'));
    await userEvent.click(panel.getByRole('button', { name: 'Custom' }));
    await userEvent.clear(panel.getByLabelText('nums'));
    await userEvent.type(panel.getByLabelText('nums'), '5, 9, 14, 20');
    await userEvent.clear(panel.getByLabelText('target'));
    await userEvent.type(panel.getByLabelText('target'), '23');
    await userEvent.click(panel.getByRole('button', { name: 'Run' }));
    expect(screen.getByTestId('problem-bar')).toHaveTextContent('Custom · nums = [5, 9, 14, 20], target = 23 → [1, 2]');
    expect(screen.queryByText('Real world')).toBeNull();
    expect(screen.queryByText('Notebook')).toBeNull();
    expect(panel.getByRole('button', { name: 'Custom' })).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(search(r).get('in')).toBe(encodeInput({ nums: [5, 9, 14, 20], target: 23 })));
  });

  it('a custom input keeps the full explainer: the page passes the problem’s watchOut, so Watch out stays (FR-14)', async () => {
    await open('/p/1?view=solution');
    const panel = within(screen.getByTestId('input-panel'));
    await userEvent.click(panel.getByRole('button', { name: 'Custom' }));
    await userEvent.clear(panel.getByLabelText('nums'));
    await userEvent.type(panel.getByLabelText('nums'), '4, 1, 6');
    await userEvent.clear(panel.getByLabelText('target'));
    await userEvent.type(panel.getByLabelText('target'), '5');
    await userEvent.click(panel.getByRole('button', { name: 'Run' }));
    await userEvent.click(screen.getByRole('button', { name: 'Hide solution' }));
    await screen.findByRole('heading', { name: 'Solution hidden' });
    expect(screen.getByRole('button', { name: 'Jump to Watch out' })).toBeInTheDocument();
    const [, at, of] = /Step (\d+) of (\d+)/.exec(readout() ?? '') ?? [];
    expect(at).toBe(of);
    expect(Number(of)).toBeGreaterThanOrEqual(6);
  });

  it('refuses a trace over 2,000 frames with the spec message', async () => {
    const real = twoSum.approaches['hash-map']!.trace;
    vi.spyOn(twoSum.approaches['hash-map']!, 'trace').mockImplementation((input, o) =>
      (input.nums as number[]).length === 3 ? Array.from({ length: 2001 }, () => real(input, o)[0]!) : real(input, o),
    );
    await open('/p/1?view=solution');
    const panel = within(screen.getByTestId('input-panel'));
    await userEvent.click(panel.getByRole('button', { name: 'Custom' }));
    await userEvent.clear(panel.getByLabelText('nums'));
    await userEvent.type(panel.getByLabelText('nums'), '1, 2, 4');
    await userEvent.clear(panel.getByLabelText('target'));
    await userEvent.type(panel.getByLabelText('target'), '3');
    await userEvent.click(panel.getByRole('button', { name: 'Run' }));
    expect(screen.getByTestId('form-error')).toHaveTextContent(
      'This input is too large to animate. Try a smaller one.',
    );
    expect(screen.getByTestId('problem-bar')).toHaveTextContent('Example 1');
  });
});

describe('Problem screen: deep links (FR-49, EC-2, EC-18)', () => {
  it('view=solution opens Stage 2 directly, remembers the slug, and honours approach, lang, ex and frame', async () => {
    await open('/p/1?view=solution&approach=brute-force&lang=typescript&ex=2&frame=3');
    expect(screen.getByRole('tab', { name: 'TypeScript' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('button', { name: 'Brute force' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('problem-bar')).toHaveTextContent('Example 2');
    expect(readout()).toMatch(/^Step 4 of/);
    expect(localStorage.getItem('stepwise.revealed')).toBe('["two-sum"]');
  });

  it('malformed values fall back without crashing', async () => {
    await open('/p/1?view=nope&approach=zzz&lang=java&ex=9&frame=-4');
    expect(screen.getByRole('heading', { name: 'Solution hidden' })).toBeInTheDocument();
    expect(screen.getByTestId('example-1')).toHaveAttribute('aria-pressed', 'true');
    expect(readout()).toBe('Step 1 of 6');
  });

  it('a frame past the end opens the last frame', async () => {
    await open('/p/1?view=solution&frame=999');
    expect(readout()).toMatch(/^Step (\d+) of \1$/);
  });

  it('an invalid `in` falls back to Example 1 with the notice', async () => {
    await open(`/p/1?view=solution&in=${encodeInput({ nums: [1, 1, 1], target: 2 })}`);
    expect(screen.getByText('The shared input could not be loaded.')).toBeInTheDocument();
    expect(screen.getByTestId('problem-bar')).toHaveTextContent('Example 1');
  });

  it('a revealed slug opens Stage 2 without `view`', async () => {
    localStorage.setItem('stepwise.revealed', '["two-sum"]');
    await open();
    expect(screen.getByRole('heading', { name: 'Watch the solution' })).toBeInTheDocument();
  });
});

describe('Problem screen: header actions (FR-49, FR-50, EC-15)', () => {
  it('bookmark toggles stepwise.bookmarks', async () => {
    await open();
    const b = screen.getByRole('button', { name: 'Bookmark' });
    await userEvent.click(b);
    expect(b).toHaveAttribute('aria-pressed', 'true');
    expect(localStorage.getItem('stepwise.bookmarks')).toBe('["two-sum"]');
  });

  it('Copy link copies a URL with the frame', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await open('/p/1?view=solution');
    await userEvent.keyboard('{ArrowRight}{ArrowRight}');
    await userEvent.click(screen.getByRole('button', { name: 'Copy link' }));
    expect(writeText).toHaveBeenCalledWith(
      expect.stringMatching(/\/p\/1\?view=solution&approach=hash-map&lang=python&ex=1&frame=2$/),
    );
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
  });

  it('without a clipboard, selects the link and says "Press Ctrl+C to copy"', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Copy link' }));
    const box = await screen.findByLabelText('Press Ctrl+C to copy');
    expect((box as HTMLInputElement).value).toMatch(/\/p\/1\?view=problem&approach=hash-map&lang=python&ex=1&frame=0$/);
    expect(box).toHaveFocus();
  });

  it('works without localStorage (FR-51, EC-12)', async () => {
    const boom = () => {
      throw new DOMException('blocked', 'SecurityError');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(boom);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(boom);
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Bookmark' }));
    expect(screen.getByRole('button', { name: 'Bookmark' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Reveal solution' }));
    expect(await screen.findByRole('tab', { name: 'Python' })).toBeInTheDocument();
  });
});
