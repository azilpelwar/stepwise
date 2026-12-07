import { describe, expect, it } from 'vitest';
import '../engine/schemas/stack';
import { panelElementIds, validatePanel } from '../engine/schemas/registry';
import { STACK_TOP_ID, type StackViewState } from '../engine/schemas/stack';
import { VISUAL_STATES, type VisualState } from '../engine/types';
import { panelView } from './panelViews';
import { StackView } from './StackView';
import { renderInMotion } from './testUtils';
import { testAxe } from './testAxe';

const stack = (values: string, over: Partial<StackViewState> = {}): StackViewState => ({
  kind: 'stack',
  items: [...values].map((value, k) => ({ id: String(k), value, state: 'default' as VisualState })),
  ...over,
});
const items = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('.viz-stack-item')];

describe('stack schema (VS-12)', () => {
  it('accepts items bottom → top; ids are the items plus the "top" tag', () => {
    const s = stack('([');
    expect(validatePanel(s)).toEqual({ ok: true, kind: 'stack' });
    expect([...panelElementIds(s)]).toEqual(['0', '1', STACK_TOP_ID]);
  });

  it('rejects duplicate and reserved ids', () => {
    expect(
      validatePanel({
        kind: 'stack',
        items: [
          { id: 'a', value: 1, state: 'default' },
          { id: 'a', value: 2, state: 'default' },
        ],
      }),
    ).toMatchObject({ ok: false });
    expect(validatePanel({ kind: 'stack', items: [{ id: STACK_TOP_ID, value: 1, state: 'default' }] })).toMatchObject({
      ok: false,
    });
  });
});

describe('StackView', () => {
  it('is registered for the "stack" panel kind', () => {
    expect(panelView('stack')).toBe(StackView);
  });

  it('draws the top item first with the "top" tag beside it, addressable by id', () => {
    const { container } = renderInMotion(<StackView state={stack('([{')} panelId="stack" />);
    const its = items(container);
    expect(its.map((i) => i.textContent)).toEqual(['{', '[', '(']);
    expect(its[0]).toHaveAttribute('data-viz-el', '2');
    const tag = container.querySelector('.viz-stack-top');
    expect(tag).toHaveTextContent('top');
    expect(tag).toHaveAttribute('data-viz-el', STACK_TOP_ID);
    expect(its[0]?.parentElement?.contains(tag)).toBe(true);
  });

  it.each(VISUAL_STATES)('renders the %s state with its non-colour cue', (state: VisualState) => {
    const { container } = renderInMotion(
      <StackView state={{ kind: 'stack', items: [{ id: '0', value: '(', state }] }} />,
    );
    const item = items(container)[0]!;
    expect(item).toHaveAttribute('data-state', state);
    expect(Boolean(item.querySelector('[data-cue="check"]'))).toBe(state === 'found');
    expect(Boolean(item.querySelector('s'))).toBe(state === 'rejected');
  });

  it('an empty stack renders its outline with "empty" and keeps the "top" tag as a fly target (VS-53)', () => {
    const { container } = renderInMotion(<StackView state={stack('')} panelId="stack" />);
    expect(container.querySelector('[data-empty]')).toHaveTextContent('empty');
    expect(container.querySelector(`[data-viz-el="${STACK_TOP_ID}"]`)).not.toBeNull();
  });

  it('a popped item rises up and out; the "top" tag moves to the next item', () => {
    const s = stack('([');
    s.items[1]!.exit = true;
    const { container } = renderInMotion(<StackView state={s} />);
    const rows = [...container.querySelectorAll<HTMLElement>('.viz-stack-row')];
    expect(rows[0]).toHaveAttribute('data-exit', 'true');
    expect(rows[0]?.style.transform).toBe('translateY(-18px)');
    expect(rows[0]?.style.opacity).toBe('0');
    expect(rows[1]?.querySelector('.viz-stack-top')).not.toBeNull();
  });

  it('a pushed item appears when its fly lands and drops in only on an animated step', () => {
    const s = stack('(', { items: [{ id: '0', value: '(', state: 'new' }] });
    const a = renderInMotion(<StackView state={s} />, 'forward-one');
    expect(items(a.container)[0]).toHaveAttribute('data-viz-appear');
    expect(items(a.container)[0]).toHaveClass('viz-stack-push');
    a.unmount();
    const b = renderInMotion(<StackView state={s} />, 'plain');
    expect(items(b.container)[0]).not.toHaveClass('viz-stack-push');
  });

  it('folds deep stacks into "+k below"', () => {
    const { container } = renderInMotion(<StackView state={stack('((((((((((')} maxVisible={8} />);
    expect(items(container)).toHaveLength(8);
    expect(container.querySelector('.viz-stack-more')).toHaveTextContent('+2 below');
    expect(items(container)[0]).toHaveAttribute('data-viz-el', '9');
  });

  it('has no serious axe violations', async () => {
    const { container } = renderInMotion(
      <div role="img" aria-label="stack = [(]">
        <StackView state={stack('([')} />
      </div>,
    );
    expect(await testAxe(container)).toEqual([]);
  });
});
