import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Animate } from '../../engine/player';
import type { Effect, PanelState } from '../../engine/types';
import { MISS_ID } from '../../engine/schemas/hashmap';
import { VizStage, type VizRow } from '../VizStage';
import { NeedRow } from '../universal/NeedRow';
import { mockAnimate, renderWithSettings, type FakeAnimation } from '../testUtils';
import type { VizSettings } from '../motion';
import { linkGeometry } from './geometry';

const panels: Record<string, PanelState> = {
  nums: {
    kind: 'array',
    cells: [
      { value: 3, state: 'done', name: 'Pens' },
      { value: 8, state: 'found', name: 'Notebook' },
      { value: 11, state: 'done' },
      { value: 5, state: 'found' },
    ],
    pointers: [{ name: 'i', index: 3, primary: true }],
    ranges: [],
    arcs: [],
  },
  seen: {
    kind: 'hashmap',
    rows: [
      { key: 3, value: 0, state: 'default' },
      { key: 8, value: 1, state: 'found' },
      { key: 11, value: 2, state: 'new' },
    ],
    miss: 4,
  },
};

const layout: VizRow[] = [
  { panel: 'nums' },
  { content: <NeedRow equation="need = 13 − 5 =" chip={8} /> },
  { columns: [{ panel: 'seen' }] },
];

const lookup: Effect[] = [
  { kind: 'fly', from: { panel: 'need', id: 'probe' }, to: { panel: 'seen', id: '8' }, label: '8' },
  { kind: 'link', from: { panel: 'seen', id: '8' }, to: { panel: 'nums', id: '1' }, state: 'found' },
];

let anim: ReturnType<typeof mockAnimate>;
beforeEach(() => {
  anim = mockAnimate();
});
afterEach(() => anim.restore());

function stage(effects: Effect[], frameKey: number, animate: Animate, settings: Partial<VizSettings> = {}) {
  return renderWithSettings(
    <VizStage panels={panels} layout={layout} label="x" animate={animate} effects={effects} frameKey={frameKey} />,
    settings,
  );
}

const chips = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('[data-viz-fly]')];
const on = (a: FakeAnimation, cls: string) => a.target instanceof Element && a.target.matches(cls);

describe('EffectOverlay fly (§6.3, VS-32)', () => {
  it('stepping forward one frame flies a chip from the source to the target (400 ms at 1×)', () => {
    const { container } = stage(lookup, 1, 'forward-one');
    const [chip] = chips(container);
    expect(chip).toHaveAttribute('data-viz-fly', '8');
    expect(chip).toHaveTextContent('8');
    const flight = anim.animations.find((a) => on(a, '.viz-fly'));
    expect(flight?.options.duration).toBe(400);
    expect(flight?.options.easing).toBe('cubic-bezier(0.2, 0, 0, 1)');
    expect(JSON.stringify(flight?.keyframes)).toContain('scale(0.9)');
  });

  it('durations scale with speed (2× halves)', () => {
    stage(lookup, 1, 'forward-one', { speed: 2 });
    expect(anim.animations.find((a) => on(a, '.viz-fly'))?.options.duration).toBe(200);
  });

  it('removes the chip when it lands', async () => {
    const { container } = stage(lookup, 1, 'forward-one');
    anim.animations.find((a) => on(a, '.viz-fly'))?.finish();
    await Promise.resolve();
    await Promise.resolve();
    expect(chips(container)).toHaveLength(0);
  });

  it('a new step cancels in-flight chips and animations first (VS-33)', () => {
    const r = stage(lookup, 1, 'forward-one');
    expect(chips(r.container)).toHaveLength(1);
    const started = [...anim.animations];
    r.rerenderWith(<VizStage panels={panels} layout={layout} label="x" animate="none" effects={[]} frameKey={2} />);
    expect(chips(r.container)).toHaveLength(0);
    for (const a of started) expect(a.cancel).toHaveBeenCalled();
  });

  it('rapid forward steps never stack chips (EC-16)', () => {
    const r = stage(lookup, 1, 'forward-one');
    r.rerenderWith(
      <VizStage panels={panels} layout={layout} label="x" animate="forward-one" effects={lookup} frameKey={2} />,
    );
    r.rerenderWith(
      <VizStage panels={panels} layout={layout} label="x" animate="forward-one" effects={lookup} frameKey={3} />,
    );
    expect(chips(r.container)).toHaveLength(1);
  });

  it.each(['plain', 'none'] as const)('does not fly when the frame is entered with %s (step back, jump)', (mode) => {
    const { container } = stage(lookup, 1, mode);
    expect(chips(container)).toHaveLength(0);
    expect(anim.animations).toHaveLength(0);
  });

  it('a target marked to appear (new row, miss row) is hidden until the chip lands', () => {
    const insert: Effect[] = [
      { kind: 'fly', from: { panel: 'nums', id: '2' }, to: { panel: 'seen', id: '11' }, label: '11→2' },
    ];
    stage(insert, 1, 'forward-one');
    const appear = anim.animations.find((a) => on(a, '[data-viz-el="11"]'));
    expect(appear?.keyframes[0]).toMatchObject({ opacity: 0 });
    anim.animations.length = 0;
    const miss: Effect[] = [
      { kind: 'fly', from: { panel: 'need', id: 'probe' }, to: { panel: 'seen', id: MISS_ID }, label: '4' },
    ];
    stage(miss, 2, 'forward-one');
    expect(anim.animations.some((a) => on(a, '.viz-miss'))).toBe(true);
  });
});

describe('EffectOverlay easing (VS-30)', () => {
  it('every overlay animation (fly chip, target appear, link draw and dot) uses the one easing', () => {
    anim.animations.length = 0;
    stage(lookup, 1, 'forward-one');
    const miss: Effect[] = [
      { kind: 'fly', from: { panel: 'need', id: 'probe' }, to: { panel: 'seen', id: MISS_ID }, label: '4' },
    ];
    stage(miss, 2, 'forward-one');
    expect(anim.animations.length).toBeGreaterThan(2);
    expect(anim.animations.map((a) => a.options.easing)).toEqual(
      anim.animations.map(() => 'cubic-bezier(0.2, 0, 0, 1)'),
    );
  });
});

describe('EffectOverlay link (§6.3, EC-5)', () => {
  it('draws a curve ending in a dot; on a forward step it draws after the fly lands (700 ms incl. 400 ms delay)', () => {
    const { container } = stage(lookup, 1, 'forward-one');
    const svg = container.querySelector('[data-testid="effect-links"]')!;
    expect(svg.querySelector('path')).toHaveAttribute('data-link', 'found');
    expect(svg.querySelector('circle')).toHaveAttribute('r', '3');
    const draw = anim.animations.find((a) => on(a, 'path'));
    expect(draw?.options.duration).toBe(700);
    expect(draw?.keyframes.map((k) => k.offset)).toEqual([0, 400 / 700, 1]);
  });

  it('stays drawn without animation when the frame is reached by a jump or step back', () => {
    const { container } = stage(lookup, 5, 'none');
    expect(container.querySelector('[data-testid="effect-links"] path')).not.toBeNull();
    expect(anim.animations).toHaveLength(0);
  });

  it('a link already shown on the previous frame is not drawn again', () => {
    const r = stage(lookup, 1, 'forward-one');
    anim.animations.length = 0;
    const link = lookup.filter((e) => e.kind === 'link');
    r.rerenderWith(
      <VizStage panels={panels} layout={layout} label="x" animate="forward-one" effects={link} frameKey={2} />,
    );
    expect(anim.animations.some((a) => on(a, 'path'))).toBe(false);
    expect(r.container.querySelector('[data-testid="effect-links"] path')).not.toBeNull();
  });

  it('is re-measured on resize without replaying', () => {
    const { container } = stage(lookup, 1, 'none');
    const before = container.querySelector('[data-testid="effect-links"] path');
    window.dispatchEvent(new Event('resize'));
    const after = container.querySelector('[data-testid="effect-links"] path');
    expect(after).not.toBeNull();
    expect(after).not.toBe(before);
    expect(anim.animations).toHaveLength(0);
  });

  it('geometry: from the row top at 1/6 of its width to 4px under the anchor', () => {
    const row = { x: 300, y: 200, w: 120, h: 34, cx: 360, cy: 217 };
    const cell = { x: 62, y: 62, w: 52, h: 52, cx: 88, cy: 88 };
    const cap = { x: 60, y: 136, w: 56, h: 15, cx: 88, cy: 143 };
    expect(linkGeometry(row, cell, cap)).toEqual({ d: 'M320 200 C320 177.5,88 177.5,88 155', end: { x: 88, y: 155 } });
  });
});

describe('EffectOverlay fold and reduced motion (VS-36)', () => {
  it('fold animates each element of the region from its unfolded look', () => {
    const fold: Effect[] = [{ kind: 'fold', panel: 'nums', from: '0', to: '1' }];
    stage(fold, 1, 'forward-one');
    const folded = anim.animations.filter((a) => on(a, '.viz-cell'));
    expect(folded.map((a) => a.target.getAttribute('data-viz-el'))).toEqual(['0', '1']);
    expect(folded[0]?.keyframes).toEqual([{ transform: 'none', opacity: 1, offset: 0 }]);
    expect(folded[0]?.options.duration).toBe(300);
  });

  it('reduced motion: no chips, no animations, links drawn instantly', () => {
    const { container } = stage([...lookup, { kind: 'fold', panel: 'nums', from: '0', to: '1' }], 1, 'forward-one', {
      reducedMotion: true,
    });
    expect(chips(container)).toHaveLength(0);
    expect(anim.animations).toHaveLength(0);
    expect(container.querySelector('[data-testid="effect-links"] path')).not.toBeNull();
  });
});
