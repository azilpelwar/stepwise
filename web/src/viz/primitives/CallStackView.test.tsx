import { describe, expect, it } from 'vitest';
import { callStackStateSchema, type CallStackViewState } from '../engine/schemas/calls';
import { panelElementIds, validatePanel } from '../engine/schemas/registry';
import { CALLS_VISIBLE, CallStackView } from './CallStackView';
import { describeCalls } from './callStackDescribe';
import { panelView } from './panelViews';
import { renderInMotion } from './testUtils';
import { testAxe } from './testAxe';

const stack = (over: Partial<CallStackViewState> = {}): CallStackViewState => ({
  kind: 'calls',
  frames: [
    { id: 'c0', fn: 'reverseList', args: '1', state: 'default', note: 'Typed' },
    { id: 'c1', fn: 'reverseList', args: '2', state: 'default' },
    { id: 'c2', fn: 'reverseList', args: '3', state: 'active' },
  ],
  ...over,
});

describe('calls panel schema (VS-19)', () => {
  it('accepts frames and addresses them by id', () => {
    expect(validatePanel(stack())).toEqual({ ok: true, kind: 'calls' });
    expect([...panelElementIds(stack())]).toEqual(['c0', 'c1', 'c2']);
  });

  it('rejects duplicate ids and empty function names', () => {
    expect(callStackStateSchema.safeParse(stack({ frames: [stack().frames[0]!, stack().frames[0]!] })).success).toBe(
      false,
    );
    expect(
      callStackStateSchema.safeParse(stack({ frames: [{ id: 'a', fn: '', args: '', state: 'default' }] })).success,
    ).toBe(false);
  });
});

describe('CallStackView (VS-19)', () => {
  it('is registered as the view of kind "calls"', () => {
    expect(panelView('calls')).toBe(CallStackView);
  });

  it('lists frames top first as fn(args), highlights the top and labels it "top"', () => {
    const { container } = renderInMotion(<CallStackView state={stack()} panelId="calls" />);
    const rows = [...container.querySelectorAll<HTMLElement>('.viz-call')];
    expect(rows.map((r) => r.textContent)).toEqual(['reverseList(3)top', 'reverseList(2)', 'reverseList(1)Typed']);
    expect(rows[0]).toHaveAttribute('data-top', 'true');
    expect(rows[1]).not.toHaveAttribute('data-top');
    expect(rows[0]).toHaveAttribute('data-viz-el', 'c2');
    expect(container).toHaveTextContent('depth 3');
  });

  it('shows the return value on the top frame before it pops', () => {
    const s = stack();
    s.frames[2]!.returns = '4';
    const { container, getByTestId } = renderInMotion(<CallStackView state={s} />);
    expect(getByTestId('call-return')).toHaveTextContent('→ 4');
    expect(container.querySelector('.viz-call-top')).toBeNull();
  });

  it('a pushed frame enters on an animated step, not on a jump', () => {
    const a = renderInMotion(<CallStackView state={stack()} />, 'forward-one');
    expect(a.container.querySelector('.viz-call')).toHaveClass('viz-m-enter');
    a.unmount();
    const b = renderInMotion(<CallStackView state={stack()} />, 'none');
    expect(b.container.querySelector('.viz-call')).not.toHaveClass('viz-m-enter');
  });

  it('found and rejected frames carry their non-colour cues', () => {
    const s = stack({ frames: [{ id: 'a', fn: 'dfs', args: '0, 1', state: 'found' }] });
    const { container } = renderInMotion(<CallStackView state={s} />);
    expect(container.querySelector('[data-cue="check"]')).not.toBeNull();
  });

  it('an empty stack renders its outline with "empty" (VS-53)', () => {
    const { container } = renderInMotion(<CallStackView state={{ kind: 'calls', frames: [] }} />);
    expect(container.querySelector('[data-empty]')).toHaveTextContent('empty');
  });

  it('caps a deep stack: the top frames, a "+k more" row, and the true depth', () => {
    const frames = Array.from({ length: 64 }, (_, k) => ({
      id: `d${k}`,
      fn: 'visit',
      args: `${k}`,
      state: 'active' as const,
    }));
    const { container, getByTestId } = renderInMotion(<CallStackView state={stack({ frames })} panelId="calls" />);
    const rows = [...container.querySelectorAll<HTMLElement>('.viz-call')];
    expect(rows).toHaveLength(CALLS_VISIBLE - 1);
    expect(rows[0]).toHaveTextContent('visit(63)top');
    expect(rows[0]).toHaveAttribute('data-top', 'true');
    expect(rows.at(-1)).toHaveTextContent(`visit(${64 - (CALLS_VISIBLE - 1)})`);
    expect(getByTestId('calls-more')).toHaveTextContent(`+${64 - (CALLS_VISIBLE - 1)} more calls below`);
    expect(container).toHaveTextContent('depth 64');
  });

  it('shows every frame up to the cap, with no "+k more" row', () => {
    const frames = Array.from({ length: CALLS_VISIBLE }, (_, k) => ({
      id: `d${k}`,
      fn: 'visit',
      args: `${k}`,
      state: 'default' as const,
    }));
    const { container, queryByTestId } = renderInMotion(<CallStackView state={stack({ frames })} />);
    expect(container.querySelectorAll('.viz-call')).toHaveLength(CALLS_VISIBLE);
    expect(queryByTestId('calls-more')).toBeNull();
  });

  it('describes itself for the stage label (NFR-2)', () => {
    expect(describeCalls('calls', stack())).toEqual(['calls: reverseList(1), reverseList(2), reverseList(3) (top)']);
    expect(describeCalls('calls', { kind: 'calls', frames: [] })).toEqual(['calls: empty']);
  });

  it('has no serious axe violations', async () => {
    const { container } = renderInMotion(<CallStackView state={stack()} />);
    expect(await testAxe(container)).toEqual([]);
  });
});
