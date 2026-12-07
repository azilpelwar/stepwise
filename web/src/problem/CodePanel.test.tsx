import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Snippet, SnippetLine } from '@/api/types';
import { CodePanel } from './CodePanel';
import { snippetText } from './code';

const line = (text: string, steps: string[] = []): SnippetLine => ({
  tokens: text
    .split(/(\s+)/)
    .filter(Boolean)
    .map((v) => ({
      t: /^\s+$/.test(v)
        ? 'ws'
        : v === 'for' || v === 'return'
          ? 'kw'
          : /^\d+$/.test(v)
            ? 'num'
            : v.startsWith('#')
              ? 'com'
              : 'id',
      v,
    })),
  steps,
});
const snippet = (prefix: string): Snippet => ({
  lines: [
    line('a = 1', ['init']),
    line('for x in y', ['loop']),
    line('b = 2', ['loop']),
    line('# note'),
    line('c'),
    line('d'),
    line('e'),
    line('return a', ['return']),
  ].map((l) => ({ ...l, tokens: [{ t: 'id', v: prefix }, ...l.tokens] })),
  helpers: { lines: [line('class MinHeap')] },
  definitions: null,
});
const snippets = { python: snippet('py'), javascript: snippet('js'), typescript: snippet('ts') };

describe('CodePanel (FR-36..FR-38)', () => {
  it('tabs in fixed order, current and previous step lines, monochrome tokens, collapsed helpers', async () => {
    const onLang = vi.fn();
    render(
      <CodePanel
        snippets={snippets}
        lang="python"
        onLang={onLang}
        step="loop"
        prevStep="init"
        compact={false}
        approachKey="a"
      />,
    );
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Python', 'JavaScript', 'TypeScript']);
    const current = document.querySelectorAll('[data-current="true"]');
    expect([...current].map((c) => c.getAttribute('data-line'))).toEqual(['2', '3']);
    expect(document.querySelector('[data-prev="true"]')).toHaveAttribute('data-line', '1');
    expect(document.querySelector('.sw-pre b')).toHaveTextContent('for');
    expect(document.querySelector('.sw-pre i')).toHaveTextContent('1');
    expect(document.querySelector('.sw-pre s')).toHaveTextContent('#');
    expect(screen.getByText('Helpers').closest('details')).not.toHaveAttribute('open');
    await userEvent.click(screen.getByRole('tab', { name: 'TypeScript' }));
    expect(onLang).toHaveBeenCalledWith('typescript');
    screen.getByRole('tab', { name: 'Python' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(onLang).toHaveBeenLastCalledWith('javascript');
  });

  it('below 640px shows the current lines ± 2 until "Show full code"', async () => {
    render(
      <CodePanel
        snippets={snippets}
        lang="python"
        onLang={() => {}}
        step="return"
        prevStep={null}
        compact
        approachKey="a"
      />,
    );
    expect([...document.querySelectorAll('.sw-pre [data-line]')].map((l) => l.getAttribute('data-line'))).toEqual([
      '6',
      '7',
      '8',
    ]);
    await userEvent.click(screen.getByRole('button', { name: 'Show full code' }));
    expect(document.querySelectorAll('.sw-pre [data-line]')).toHaveLength(8);
  });

  it('Copy code copies helpers + code without markers; without a clipboard it selects the code (EC-15)', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const { unmount } = render(
      <CodePanel
        snippets={snippets}
        lang="python"
        onLang={() => {}}
        step="init"
        prevStep={null}
        compact={false}
        approachKey="a"
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Copy code' }));
    expect(writeText).toHaveBeenCalledWith(snippetText(snippets.python));
    expect(snippetText(snippets.python)).toMatch(/^class MinHeap\n\npya = 1/);
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
    unmount();
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    render(
      <CodePanel
        snippets={snippets}
        lang="python"
        onLang={() => {}}
        step="init"
        prevStep={null}
        compact={false}
        approachKey="a"
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Copy code' }));
    expect(await screen.findByRole('button', { name: 'Press Ctrl+C to copy' })).toBeInTheDocument();
    expect(window.getSelection()?.toString()).toContain('pya = 1');
  });
});
