// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  chapterStartIndices,
  clampFrame,
  createPlayer,
  keyMomentIndices,
  playerControls,
  playerForExplainer,
  playerForTrace,
  reducePlayer,
  tickDelay,
  type PlayerAction,
  type PlayerState,
} from './player';
import type { ExplainerFrame, Frame } from './types';

const base = (o: Partial<PlayerState> = {}): PlayerState => ({
  ...createPlayer({ frameCount: 10, markers: [3, 7], holds: [3, 7] }),
  ...o,
});
const run = (s: PlayerState, ...actions: PlayerAction[]) => actions.reduce((acc, a) => reducePlayer(acc, a).state, s);

describe('play / pause / replay (FR-24)', () => {
  it('toggle starts and stops autoplay without moving', () => {
    const t = reducePlayer(base(), { type: 'toggle' });
    expect(t.state).toMatchObject({ playing: true, index: 0 });
    expect(t.animate).toBe('none');
    expect(reducePlayer(t.state, { type: 'toggle' }).state.playing).toBe(false);
  });

  it('labels Play / Pause / Replay', () => {
    expect(playerControls(base()).playLabel).toBe('Play');
    expect(playerControls(base({ playing: true })).playLabel).toBe('Pause');
    expect(playerControls(base({ index: 9 })).playLabel).toBe('Replay');
  });

  it('Replay at the last frame restarts at frame 0 and plays, without transitions', () => {
    const t = reducePlayer(base({ index: 9 }), { type: 'toggle' });
    expect(t.state).toMatchObject({ index: 0, playing: true });
    expect(t.animate).toBe('none');
    expect(reducePlayer(base({ index: 9 }), { type: 'play' }).state).toMatchObject({ index: 0, playing: true });
  });

  it('does not play a one-frame or empty player', () => {
    expect(reducePlayer(createPlayer({ frameCount: 1 }), { type: 'play' }).state.playing).toBe(false);
    expect(reducePlayer(createPlayer({ frameCount: 0 }), { type: 'toggle' }).state.playing).toBe(false);
  });
});

describe('autoplay ticks', () => {
  it('advances one frame with forward animation', () => {
    const t = reducePlayer(base({ playing: true }), { type: 'tick' });
    expect(t.state.index).toBe(1);
    expect(t.animate).toBe('forward-one');
    expect(t.state.playing).toBe(true);
  });

  it('stops at the last frame and emits reached-end once (FR-35)', () => {
    const t = reducePlayer(base({ playing: true, index: 8 }), { type: 'tick' });
    expect(t.state).toMatchObject({ index: 9, playing: false });
    expect(t.events).toEqual([{ type: 'reached-end' }]);
    const again = reducePlayer(t.state, { type: 'tick' });
    expect(again.state.index).toBe(9);
    expect(again.events).toEqual([]);
  });

  it('ignores a stale tick after pause', () => {
    const t = reducePlayer(base({ playing: false, index: 2 }), { type: 'tick' });
    expect(t.state.index).toBe(2);
    expect(t.animate).toBe('none');
  });

  it('tickDelay: 900 ms at 1×, 2.5× on key-moment frames (FR-31), null when paused or at end', () => {
    expect(tickDelay(base({ playing: true, index: 1 }))).toBe(900);
    expect(tickDelay(base({ playing: true, index: 3 }))).toBe(2250);
    expect(tickDelay(base({ playing: true, index: 3, speed: 4 }))).toBe(562.5);
    expect(tickDelay(base({ playing: true, index: 1, speed: 0.5 }))).toBe(1440);
    expect(tickDelay(base({ playing: true, index: 1, speed: 2 }))).toBe(450);
    expect(tickDelay(base({ playing: false, index: 1 }))).toBeNull();
    expect(tickDelay(base({ playing: true, index: 9 }))).toBeNull();
  });

  it('a full autoplay run visits every frame once and reports the end', () => {
    let s = reducePlayer(base(), { type: 'play' }).state;
    const visited = [s.index];
    let ended = 0;
    while (s.playing) {
      const t = reducePlayer(s, { type: 'tick' });
      ended += t.events.length;
      s = t.state;
      visited.push(s.index);
    }
    expect(visited).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(ended).toBe(1);
  });
});

describe('stepping (FR-25, FR-26, VS-32, VS-33, EC-16)', () => {
  it('step forward is forward-one; step back is plain', () => {
    const f = reducePlayer(base({ index: 4 }), { type: 'step-forward' });
    expect([f.state.index, f.animate]).toEqual([5, 'forward-one']);
    const b = reducePlayer(base({ index: 4 }), { type: 'step-back' });
    expect([b.state.index, b.animate]).toEqual([3, 'plain']);
  });

  it('rapid presses move one frame per press', () => {
    const s = run(
      base(),
      { type: 'step-forward' },
      { type: 'step-forward' },
      { type: 'step-forward' },
      { type: 'step-back' },
    );
    expect(s.index).toBe(2);
  });

  it('is disabled at the ends', () => {
    const start = playerControls(base());
    expect([start.canStepBack, start.canJumpStart, start.canStepForward, start.canJumpEnd]).toEqual([
      false,
      false,
      true,
      true,
    ]);
    const end = playerControls(base({ index: 9 }));
    expect([end.canStepBack, end.canJumpStart, end.canStepForward, end.canJumpEnd]).toEqual([true, true, false, false]);
    expect(reducePlayer(base(), { type: 'step-back' }).state.index).toBe(0);
    expect(reducePlayer(base({ index: 9 }), { type: 'step-forward' }).state.index).toBe(9);
  });

  it('jumps render without transitions', () => {
    expect(reducePlayer(base({ index: 4 }), { type: 'jump-start' })).toMatchObject({
      state: { index: 0 },
      animate: 'none',
    });
    const end = reducePlayer(base({ index: 4 }), { type: 'jump-end' });
    expect(end).toMatchObject({ state: { index: 9 }, animate: 'none', events: [{ type: 'reached-end' }] });
  });

  it('manual navigation pauses autoplay', () => {
    for (const a of ['step-forward', 'step-back', 'jump-start', 'jump-end', 'next-marker', 'prev-marker'] as const) {
      expect(reducePlayer(base({ playing: true, index: 5 }), { type: a }).state.playing).toBe(false);
    }
    expect(reducePlayer(base({ playing: true, index: 5 }), { type: 'seek', index: 2 }).state.playing).toBe(false);
  });
});

describe('key moments and chapters (FR-27)', () => {
  it('next / previous marker jump without transitions', () => {
    expect(reducePlayer(base({ index: 0 }), { type: 'next-marker' })).toMatchObject({
      state: { index: 3 },
      animate: 'none',
    });
    expect(reducePlayer(base({ index: 3 }), { type: 'next-marker' }).state.index).toBe(7);
    expect(reducePlayer(base({ index: 7 }), { type: 'prev-marker' }).state.index).toBe(3);
    expect(reducePlayer(base({ index: 5 }), { type: 'prev-marker' }).state.index).toBe(3);
  });

  it('is disabled when there is no marker in that direction', () => {
    expect(playerControls(base({ index: 3 })).canPrevMarker).toBe(false);
    expect(playerControls(base({ index: 7 })).canNextMarker).toBe(false);
    expect(reducePlayer(base({ index: 8 }), { type: 'next-marker' }).state.index).toBe(8);
    const none = createPlayer({ frameCount: 5 });
    expect([playerControls(none).canPrevMarker, playerControls(none).canNextMarker]).toEqual([false, false]);
  });

  it('derives markers from key moments and chapter starts', () => {
    const frames = [{}, { keyMoment: { label: 'a' } }, {}, { keyMoment: { label: 'b' } }] as Frame[];
    expect(keyMomentIndices(frames)).toEqual([1, 3]);
    const p = playerForTrace(frames, 2);
    expect(p).toMatchObject({ markers: [1, 3], holds: [1, 3], speed: 2, frameCount: 4 });
    const chapters = ['input', 'input', 'goal', 'answer', 'answer', 'watch-out'].map((chapter) => ({
      chapter,
    })) as ExplainerFrame[];
    expect(chapterStartIndices(chapters)).toEqual([0, 2, 3, 5]);
    expect(playerForExplainer(chapters)).toMatchObject({
      markers: [0, 2, 3, 5],
      holds: [],
      speed: 1,
      speedLocked: true,
    });
  });

  it('Stage 1 does not hold chapter frames', () => {
    const chapters = ['input', 'goal', 'answer'].map((chapter) => ({ chapter })) as ExplainerFrame[];
    const s = { ...playerForExplainer(chapters, 1), playing: true };
    expect(tickDelay(s)).toBe(900);
  });
});

describe('scrubber (FR-28)', () => {
  it('seeks without transitions and clamps', () => {
    expect(reducePlayer(base(), { type: 'seek', index: 6 })).toMatchObject({ state: { index: 6 }, animate: 'none' });
    expect(reducePlayer(base(), { type: 'seek', index: 99 }).state.index).toBe(9);
    expect(reducePlayer(base({ index: 4 }), { type: 'seek', index: -3 }).state.index).toBe(0);
  });

  it('reports reached-end when scrubbed to the last frame', () => {
    expect(reducePlayer(base(), { type: 'seek', index: 9 }).events).toEqual([{ type: 'reached-end' }]);
  });
});

describe('speed (FR-29)', () => {
  it('sets one of the four speeds and ignores others', () => {
    expect(reducePlayer(base(), { type: 'set-speed', speed: 4 }).state.speed).toBe(4);
    expect(reducePlayer(base(), { type: 'set-speed', speed: 3 }).state.speed).toBe(1);
  });

  it('keeps frame and play state when speed changes', () => {
    const s = reducePlayer(base({ index: 5, playing: true }), { type: 'set-speed', speed: 2 }).state;
    expect(s).toMatchObject({ index: 5, playing: true, speed: 2 });
  });

  it('is fixed at 1× in Stage 1', () => {
    const s = playerForExplainer([{ chapter: 'input' }, { chapter: 'goal' }] as ExplainerFrame[]);
    expect(reducePlayer(s, { type: 'set-speed', speed: 4 }).state.speed).toBe(1);
  });
});

describe('reset rules (FR-33, EC-3, EC-4)', () => {
  it('load (input, example or approach change) → frame 0, paused, speed kept', () => {
    const t = reducePlayer(base({ index: 6, playing: true, speed: 2 }), {
      type: 'load',
      frameCount: 20,
      markers: [5],
      holds: [5],
    });
    expect(t.state).toMatchObject({ index: 0, playing: false, speed: 2, frameCount: 20, markers: [5], holds: [5] });
    expect(t.animate).toBe('none');
    expect(t.events).toEqual([]);
  });

  it('load can autoplay (explainer example click) and open a deep-link frame', () => {
    expect(reducePlayer(base(), { type: 'load', frameCount: 8, autoplay: true }).state.playing).toBe(true);
    const deep = reducePlayer(base(), { type: 'load', frameCount: 8, index: 7 });
    expect(deep.state.index).toBe(7);
    expect(deep.events).toEqual([{ type: 'reached-end' }]);
    expect(reducePlayer(base(), { type: 'load', frameCount: 8, index: 7, autoplay: true }).state.playing).toBe(false);
  });

  it('language change keeps frame and play state', () => {
    const s = base({ index: 6, playing: true });
    const t = reducePlayer(s, { type: 'set-language' });
    expect(t.state).toEqual(s);
    expect(t.animate).toBe('none');
  });
});

describe('tab visibility (FR-32, EC-10)', () => {
  it('hidden pauses and visible does not resume', () => {
    const hidden = reducePlayer(base({ playing: true, index: 4 }), { type: 'visibility', hidden: true }).state;
    expect(hidden).toMatchObject({ playing: false, index: 4 });
    expect(reducePlayer(hidden, { type: 'visibility', hidden: false }).state.playing).toBe(false);
  });
});

describe('readout and frame clamping (FR-30, FR-49)', () => {
  it('reads "Step n of N"', () => {
    expect(playerControls(base({ index: 11 - 10 })).readout).toBe('Step 2 of 10');
    expect(playerControls(createPlayer({ frameCount: 48, index: 11 })).readout).toBe('Step 12 of 48');
    expect(playerControls(createPlayer({ frameCount: 0 })).readout).toBe('Step 0 of 0');
  });

  it('clampFrame: non-integer or negative → 0, past the end → last', () => {
    expect(clampFrame('3', 10)).toBe(3);
    expect(clampFrame('abc', 10)).toBe(0);
    expect(clampFrame(2.5, 10)).toBe(0);
    expect(clampFrame(-1, 10)).toBe(0);
    expect(clampFrame(50, 10)).toBe(9);
    expect(clampFrame('', 10)).toBe(0);
    expect(clampFrame(undefined, 10)).toBe(0);
  });

  it('clampFrame: string frames must be plain digits (1e1, 0x5, " 3", "3.0" fall back to 0)', () => {
    expect(clampFrame('1e1', 20)).toBe(0);
    expect(clampFrame('0x5', 20)).toBe(0);
    expect(clampFrame(' 3', 20)).toBe(0);
    expect(clampFrame('3.0', 20)).toBe(0);
    expect(clampFrame('+3', 20)).toBe(0);
    expect(clampFrame('007', 20)).toBe(7);
    expect(clampFrame('99999999999999999999', 20)).toBe(19);
  });

  it('createPlayer drops markers outside the trace and sorts them', () => {
    expect(createPlayer({ frameCount: 5, markers: [4, 1, 9, 1, -1] }).markers).toEqual([1, 4]);
  });
});
