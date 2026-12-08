// @vitest-environment node
import { describe, expect, it } from 'vitest';
import '../../engine/schemas';
import '../../engine/schemas/graph';
import '../../engine/schemas/queue';
import '../../engine/schemas/calls';
import { checkSignatures, checkTrace } from '../../engine/checks';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_CONTENT_DIR, assertProblemChecks } from '../../engine/testing';
import { LANGUAGE_EXTENSIONS, parseSnippet } from '../../engine/snippets';
import type { CallStackViewState } from '../../engine/schemas/calls';
import { graphStateSchema, type GraphViewState } from '../../engine/schemas/graph';
import type { QueueViewState } from '../../engine/schemas/queue';
import type { Frame, Scenario } from '../../engine/types';
import { describeGraph, layoutGraph } from '../../primitives/graphGeometry';
import problem from './index';
import { MESSAGES } from './inputs';

const watchOut = 'A cycle of prerequisites makes it impossible.';
const ex1 = {
  numCourses: 4,
  prerequisites: [
    [1, 0],
    [3, 0],
    [2, 1],
    [2, 3],
  ],
};
const ex1Names = { prerequisites: { 0: 'Intro', 1: 'Data Struct', 2: 'Sys Design', 3: 'Databases' } };
const ex2 = {
  numCourses: 3,
  prerequisites: [
    [0, 1],
    [1, 2],
    [2, 0],
  ],
};
const ex2Names = { prerequisites: { 0: 'Compile', 1: 'Link', 2: 'Package' } };
const ex3 = { numCourses: 2, prerequisites: [] };
type WithPanels = { panels: Record<string, unknown> } | undefined;
const graphOf = (f: WithPanels) => f?.panels.graph as GraphViewState;
const queueOf = (f: WithPanels) => f?.panels.queue as QueueViewState;
const callsOf = (f: WithPanels) => f?.panels.calls as CallStackViewState;
const nodeStates = (g: GraphViewState) => g.nodes.map((n) => n.state);
const edgeStates = (g: GraphViewState) => Object.fromEntries(g.edges.map((e) => [`${e.from}>${e.to}`, e.state]));
const badges = (g: GraphViewState) => g.nodes.map((n) => n.badge ?? null);
const approaches = Object.entries(problem.approaches).map(([key, a]) => ({ key, ...a }));
const kahn = problem.approaches['kahn-bfs']!;
const dfs = problem.approaches['dfs-cycle']!;

describe('course-schedule problem checks (EN-8, EN-13–EN-15, EN-22, EN-24–EN-26)', () => {
  it('passes every engine check on the examples and 200 seeded random inputs', () => {
    const report = assertProblemChecks({
      slug: problem.slug,
      approaches,
      explainer: problem.explainer,
      reference: problem.reference,
      inputs: problem.inputs,
      orderInsensitive: problem.orderInsensitive,
      leadPanel: problem.leadPanel,
    });
    expect(report.stats.examples).toBe(3);
    expect(report.stats.randomInputs).toBe(200);
  });

  it('declares two different signatures (VS-41): panels, motions and counters all differ', () => {
    expect(checkSignatures(approaches)).toEqual([]);
    expect(kahn.counterLabel).toBe('courses taken');
    expect(dfs.counterLabel).toBe('edges followed');
    expect(Object.values(kahn.panelKinds).sort()).toEqual(['graph', 'queue']);
    expect(Object.values(dfs.panelKinds).sort()).toEqual(['calls', 'graph']);
  });

  it('random inputs cover both answers, empty pairs and the largest sizes', () => {
    const answers = new Set<unknown>();
    let empty = 0;
    let max = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const input = problem.inputs.randomValid(seed);
      answers.add(problem.reference(input));
      const m = (input.prerequisites as unknown[]).length;
      if (m === 0) empty++;
      max = Math.max(max, m);
      expect(problem.inputs.validate(input)).toEqual({ ok: true });
    }
    expect(answers).toEqual(new Set([true, false]));
    expect(empty).toBeGreaterThan(0);
    expect(max).toBe(12);
    expect(problem.inputs.randomValid(7)).toEqual(problem.inputs.randomValid(7));
  });

  it('every frame of a trace keeps every node in place (deterministic layout)', () => {
    for (const input of [ex1, ex2, problem.inputs.randomValid(3), problem.inputs.randomValid(11)]) {
      for (const a of [kahn, dfs]) {
        const layouts = a.trace(input).map((f) => JSON.stringify([...layoutGraph(graphOf(f)).pos]));
        expect(new Set(layouts).size).toBe(1);
      }
      const ex = problem.explainer({ input, expected: problem.reference(input), scenario: null, watchOut });
      expect(new Set(ex.map((f) => JSON.stringify([...layoutGraph(graphOf(f)).pos]))).size).toBe(1);
    }
  });
});

describe('course-schedule explainer', () => {
  const scenario: Scenario = {
    icon: 'graduation',
    title: 'Plan a degree',
    story: 'x',
    names: ex1Names,
    mapping: [
      ['numCourses', 'the 4 courses of the degree'],
      ['prerequisites', 'p'],
      ['answer', 'a'],
    ],
    narration: { goal: 'G', answer: 'A', watchOut: 'W' },
  };
  const frames = problem.explainer({ input: ex1, expected: true, scenario, watchOut });

  it('plays Input → Goal → Answer → Watch out in 6 frames, courses entering with names and the numCourses badge', () => {
    expect(frames.map((f) => f.chapter)).toEqual(['input', 'input', 'goal', 'answer', 'answer', 'watch-out']);
    expect(frames[0]?.enter).toBe(true);
    expect(frames[0]?.badge).toEqual({ label: 'numCourses', value: 4 });
    expect(frames[0]?.narration).toBe(
      'numCourses = 4: the 4 courses of the degree, numbered 0 to 3. Each of the 4 arrows is a prerequisite.',
    );
    expect(graphOf(frames[0]).nodes.map((n) => n.name)).toEqual(['Intro', 'Data Struct', 'Sys Design', 'Databases']);
    expect(graphOf(frames[0]).edges.map((e) => `${e.from}>${e.to}`)).toEqual(['c0>c1', 'c0>c3', 'c1>c2', 'c3>c2']);
    expect(frames[1]?.narration).toBe(
      'A pair [a, b] is an arrow b → a: take b before a. [1, 0] means Intro (0) comes before Data Struct (1).',
    );
    expect(edgeStates(graphOf(frames[1]))['c0>c1']).toBe('active');
    expect(frames[2]?.narration).toBe('G');
    expect(frames[2]?.goal).toBe('Can every course be finished?');
    expect(frames[2]?.badge?.emphasized).toBe(true);
  });

  it('answers with a valid order as numbered badges, then output true', () => {
    expect(badges(graphOf(frames[3]))).toEqual(['#1', '#2', '#4', '#3']);
    expect(nodeStates(graphOf(frames[3]))).toEqual(['found', 'found', 'found', 'found']);
    expect(frames[3]?.narration).toBe(
      'One order works: Intro, Data Struct, Databases, Sys Design. Every arrow points to a later course.',
    );
    expect(frames[4]?.output).toBe(true);
    expect(frames[4]?.narration).toBe('A');
    expect(problem.resultDetails(ex1, true, ex1Names)).toEqual(['order: Intro → Data Struct → Databases → Sys Design']);
  });

  it('warns with a hypothetical arrow that would close a loop (dashed, ignored by the layout)', () => {
    const g = graphOf(frames[5]);
    expect(frames[5]?.narration).toBe('W');
    const extra = g.edges.find((e) => e.extra);
    expect(extra).toMatchObject({ from: 'c2', to: 'c0', state: 'rejected', label: 'if added' });
    expect(nodeStates(g)).toEqual(['rejected', 'rejected', 'rejected', 'default']);
  });

  it('a cyclic input draws the loop rejected and outputs false', () => {
    const f = problem.explainer({ input: ex2, expected: false, scenario: null, watchOut });
    expect(f.map((x) => x.chapter)).toEqual(['input', 'input', 'goal', 'answer', 'answer', 'watch-out']);
    expect(f[3]?.narration).toBe(
      '0 → 2 → 1 → 0 is a loop: each of these waits on another, so none of them can go first.',
    );
    expect(nodeStates(graphOf(f[3]))).toEqual(['rejected', 'rejected', 'rejected']);
    expect(Object.values(edgeStates(graphOf(f[3])))).toEqual(['rejected', 'rejected', 'rejected']);
    expect(f[4]?.output).toBe(false);
    expect(f[5]?.narration).toBe(watchOut);
    expect(problem.resultDetails(ex2, false, ex2Names)).toEqual(['cycle: Compile → Package → Link → Compile']);
    expect(problem.resultDetails(ex2, false, undefined)).toEqual(['cycle: 0 → 2 → 1 → 0']);
  });

  it('reads correctly without a scenario; no pairs and a single course stay schema-valid', () => {
    const none = problem.explainer({ input: ex3, expected: true, scenario: null, watchOut });
    expect(none[0]?.narration).toBe('numCourses = 2: courses numbered 0 and 1. No arrows join them.');
    expect(none[1]?.narration).toBe('prerequisites is empty: there are no arrows, so no course waits on another.');
    expect(none[3]?.narration).toBe('No arrows, so any order works: for example 0, then 1.');
    expect(graphOf(none[5]).edges.filter((e) => e.extra)).toHaveLength(2);
    for (const input of [{ numCourses: 1, prerequisites: [] }, ex3, ex2, problem.inputs.randomValid(5)]) {
      const f = problem.explainer({ input, expected: problem.reference(input), scenario: null, watchOut });
      expect(f.length).toBe(6);
      for (const frame of f) expect(graphStateSchema.safeParse(frame.panels.graph).success).toBe(true);
    }
    const one = problem.explainer({
      input: { numCourses: 1, prerequisites: [] },
      expected: true,
      scenario: null,
      watchOut,
    });
    expect(graphOf(one[5]).edges).toEqual([
      { id: 'x0', from: 'c0', to: 'c0', state: 'rejected', extra: true, label: 'if added' },
    ]);
  });
});

describe('course-schedule Kahn trace (signature: peel off what is ready)', () => {
  const frames = kahn.trace(ex1, { names: ex1Names });

  it('counts in-degrees, queues the ready course, then takes and unlocks in order', () => {
    expect(frames.map((f) => f.step)).toEqual([
      'init',
      'count-indegree',
      'count-indegree',
      'count-indegree',
      'count-indegree',
      'enqueue', // Intro
      'take',
      'decrement',
      'enqueue',
      'decrement',
      'enqueue', // Intro unlocks Data Struct, Databases
      'take',
      'decrement', // Data Struct
      'take',
      'decrement',
      'enqueue', // Databases unlocks Sys Design
      'take', // Sys Design
      'return',
    ]);
    expect(badges(graphOf(frames[0]))).toEqual(['in 0', 'in 0', 'in 0', 'in 0']);
    expect(Object.values(edgeStates(graphOf(frames[0])))).toEqual(['ghost', 'ghost', 'ghost', 'ghost']);
    expect(badges(graphOf(frames[4]))).toEqual(['in 0', 'in 1', 'in 2', 'in 1']);
    expect(frames[4]?.narration).toBe(
      '[2, 3]: Databases (3) comes before Sys Design (2), which now waits on 2 courses.',
    );
    expect(frames[4]?.vars).toEqual([
      ['course', 2],
      ['before', 3],
      ['indegree', [0, 1, 2, 1]],
    ]);
  });

  it('flies a ready course from the graph into the queue', () => {
    const enq = frames[5]!;
    expect(enq.effects).toEqual([
      { kind: 'fly', from: { panel: 'graph', id: 'c0' }, to: { panel: 'queue', id: 'c0' }, label: '0' },
    ]);
    expect(queueOf(enq).items).toEqual([{ id: 'c0', value: 0, state: 'new', name: 'Intro' }]);
    expect(graphOf(enq).nodes[0]?.state).toBe('new');
  });

  it('taking a course fades its arrows and counts the badges down; reaching 0 unlocks', () => {
    const take = frames[6]!;
    expect(queueOf(take).items[0]).toMatchObject({ id: 'c0', exit: true });
    expect(take.counter).toEqual({ label: 'courses taken', value: 1 });
    expect(graphOf(take).pointers).toEqual([{ name: 'course', node: 'c0', primary: true }]);
    const dec = frames[7]!;
    expect(badges(graphOf(dec))[1]).toBe('in 0');
    expect(edgeStates(graphOf(dec))['c0>c1']).toBe('active');
    expect(nodeStates(graphOf(dec))).toEqual(['active', 'compare', 'default', 'default']);
    expect(edgeStates(graphOf(frames[9]))['c0>c1']).toBe('done');
    expect(frames[8]?.keyMoment).toEqual({ label: 'Course unlocked' });
    expect(frames[8]?.narration).toBe(
      'Data Struct (1) has all its prerequisites now: it is unlocked and joins the back of the queue.',
    );
    expect(frames[12]?.narration).toBe('Data Struct (1) is done, so Sys Design (2) waits on one fewer: 1 course left.');
  });

  it('ends with every course taken', () => {
    const last = frames.at(-1) as Frame;
    expect(last.result).toBe(true);
    expect(last.keyMoment).toEqual({ label: 'All courses taken' });
    expect(last.counter.value).toBe(4);
    expect(last.compare).toBeUndefined();
    expect(nodeStates(graphOf(last))).toEqual(['found', 'found', 'found', 'found']);
  });

  it('a cycle leaves its courses waiting: rejected, with the loop arrows dashed', () => {
    const f = kahn.trace(ex2, { names: ex2Names });
    expect(f.map((x) => x.step)).toEqual(['init', 'count-indegree', 'count-indegree', 'count-indegree', 'return']);
    const last = f.at(-1)!;
    expect(last.result).toBe(false);
    expect(last.keyMoment).toEqual({ label: 'Stuck: a cycle remains' });
    expect(last.narration).toBe(
      'The queue is empty but 3 courses were never ready: Compile, Link and Package wait on each other. Return false.',
    );
    expect(nodeStates(graphOf(last))).toEqual(['rejected', 'rejected', 'rejected']);
    expect(Object.values(edgeStates(graphOf(last)))).toEqual(['rejected', 'rejected', 'rejected']);
    // The text description calls Kahn's leftover arrows blocked edges, not cycle edges.
    expect(describeGraph('graph', graphOf(last)).join(' · ')).toContain('blocked edges');
    expect(describeGraph('graph', graphOf(last)).join(' · ')).not.toContain('cycle edges');
    // Courses behind the loop are stuck too; courses before it are taken.
    const behind = kahn
      .trace({
        numCourses: 4,
        prerequisites: [
          [1, 0],
          [2, 1],
          [1, 2],
          [3, 2],
        ],
      })
      .at(-1)!;
    expect(nodeStates(graphOf(behind))).toEqual(['found', 'rejected', 'rejected', 'rejected']);
    expect(behind.counter.value).toBe(1);
  });
});

describe('course-schedule DFS trace (signature: follow the trail, catch the loop)', () => {
  it('visits deep first, follows each arrow once, finishes on the way back', () => {
    const frames = dfs.trace(ex1, { names: ex1Names });
    expect(frames.map((f) => f.step)).toEqual([
      'init',
      'visit',
      'follow', // Intro → Data Struct
      'visit',
      'follow', // Data Struct → Sys Design
      'visit',
      'finish', // Sys Design
      'finish', // Data Struct
      'follow',
      'visit',
      'follow',
      'finish', // Intro → Databases → (Sys Design done)
      'finish', // Intro
      'return',
    ]);
    const deep = frames[5]!;
    expect(graphOf(deep).trail).toEqual(['c0', 'c1', 'c2']);
    expect(nodeStates(graphOf(deep))).toEqual(['active', 'active', 'active', 'default']);
    expect(callsOf(deep).frames.map((c) => c.args)).toEqual(['0', '1', '2']);
    expect(callsOf(deep).frames.at(-1)).toMatchObject({ fn: 'visit', note: 'Sys Design', state: 'active' });
    expect(edgeStates(graphOf(deep))).toMatchObject({ 'c0>c1': 'active', 'c1>c2': 'active', 'c0>c3': 'default' });
    // The return value shows one step before the frame pops.
    expect(callsOf(frames[6]).frames.at(-1)).toMatchObject({ args: '2', returns: 'true' });
    expect(callsOf(frames[7]).frames.map((c) => c.args)).toEqual(['0', '1']);
    expect(nodeStates(graphOf(frames[6]))[2]).toBe('done');
    expect(frames[10]?.narration).toBe(
      'Arrow Databases → Sys Design: Sys Design (2) is already finished, so there is nothing new behind it.',
    );
    expect(frames[12]?.keyMoment).toEqual({ label: 'No cycles' });
    const last = frames.at(-1)!;
    expect(last.result).toBe(true);
    expect(last.counter).toEqual({ label: 'edges followed', value: 4 });
    expect(last.compare).toEqual({
      mine: 3,
      optimal: 2,
      mineLabel: 'DFS · 3 calls deep',
      optimalLabel: 'Kahn · 2 courses queued at most',
    });
    expect(last.keyMoment).toEqual({ label: 'Same answer, more memory' });
    expect(callsOf(last).frames).toEqual([]);
  });

  it('meeting a course on the current path draws the back edge rejected and stops', () => {
    const frames = dfs.trace(ex2, { names: ex2Names });
    expect(frames.map((f) => f.step)).toEqual([
      'init',
      'visit',
      'follow',
      'visit',
      'follow',
      'visit',
      'follow',
      'back-edge',
      'return',
    ]);
    const back = frames[7]!;
    expect(back.keyMoment).toEqual({ label: 'Cycle found' });
    expect(back.narration).toBe(
      'Compile (0) is on the path already: the arrow loops back. Compile → Package → Link → Compile is a cycle.',
    );
    const g = graphOf(back);
    expect(g.edges.find((e) => e.label)).toMatchObject({ from: 'c1', to: 'c0', state: 'rejected', label: 'back edge' });
    expect(nodeStates(g)).toEqual(['rejected', 'rejected', 'rejected']);
    const last = frames.at(-1)!;
    expect(last.result).toBe(false);
    expect(graphOf(last).edges.find((e) => e.label)?.label).toBe('back edge');
    expect(last.compare).toMatchObject({ mine: 3, optimal: 0 });
    // A cycle away from the first course: the first course is finished and stays done.
    const later = dfs
      .trace({
        numCourses: 3,
        prerequisites: [
          [2, 1],
          [1, 2],
        ],
      })
      .at(-1)!;
    expect(nodeStates(graphOf(later))).toEqual(['done', 'rejected', 'rejected']);
  });
});

describe('course-schedule empty input (EC-7)', () => {
  it('no pairs: both approaches give a short valid trace that returns true', () => {
    const k = kahn.trace(ex3);
    expect(k.map((f) => f.step)).toEqual(['init', 'enqueue', 'enqueue', 'take', 'take', 'return']);
    expect(k[0]?.narration).toBe('2 courses and no pairs: no course waits on any other.');
    expect(checkTrace(k, { declaredPanels: kahn.panelKinds, expected: true })).toEqual([]);
    const d = dfs.trace(ex3);
    expect(d.map((f) => f.step)).toEqual(['init', 'visit', 'finish', 'visit', 'finish', 'return']);
    expect(d.at(-1)?.compare).toMatchObject({ mine: 1, optimal: 2 });
    expect(d.at(-1)?.keyMoment).toEqual({ label: 'Same answer, less memory' });
    expect(checkTrace(d, { declaredPanels: dfs.panelKinds, expected: true, requireCompare: true })).toEqual([]);
    const one = kahn.trace({ numCourses: 1, prerequisites: [] });
    expect(one.at(-1)?.result).toBe(true);
    expect(queueOf(one[0]).items).toEqual([]);
  });

  it('an empty prerequisites list is valid custom input', () => {
    expect(problem.inputs.validate({ numCourses: 1, prerequisites: [] })).toEqual({ ok: true });
  });
});

describe('course-schedule inputs (EN-21)', () => {
  const v = problem.inputs.validate;
  const pairs = (n: number) => Array.from({ length: n }, (_, k) => [k % 8, (k + 1) % 8]);
  it('accepts the limits and rejects each broken limit with its message', () => {
    expect(v(ex1)).toEqual({ ok: true });
    expect(
      v({
        numCourses: 8,
        prerequisites: pairs(8).concat([
          [0, 2],
          [0, 3],
          [0, 4],
          [0, 5],
        ]),
      }),
    ).toEqual({ ok: true });
    expect(
      v({
        numCourses: 2,
        prerequisites: [
          [0, 1],
          [1, 0],
        ],
      }),
    ).toEqual({ ok: true });
    expect(v({ numCourses: 0, prerequisites: [] })).toEqual({ ok: false, errors: { numCourses: MESSAGES.numCourses } });
    expect(v({ numCourses: 9, prerequisites: [] })).toEqual({ ok: false, errors: { numCourses: MESSAGES.numCourses } });
    expect(v({ numCourses: 2.5, prerequisites: [] })).toEqual({
      ok: false,
      errors: { numCourses: MESSAGES.numCourses },
    });
    expect(
      v({
        numCourses: 8,
        prerequisites: pairs(8).concat([
          [0, 2],
          [0, 3],
          [0, 4],
          [0, 5],
          [0, 6],
        ]),
      }),
    ).toEqual({
      ok: false,
      errors: { prerequisites: MESSAGES.pairsSize },
    });
    expect(v({ numCourses: 3, prerequisites: [[0, 3]] })).toEqual({
      ok: false,
      errors: { prerequisites: 'Course numbers must be from 0 to 2.' },
    });
    expect(v({ numCourses: 3, prerequisites: [[-1, 0]] })).toEqual({
      ok: false,
      errors: { prerequisites: 'Course numbers must be from 0 to 2.' },
    });
    expect(v({ numCourses: 1, prerequisites: [[0, 1]] })).toEqual({
      ok: false,
      errors: { prerequisites: 'With 1 course, the only course number is 0.' },
    });
    expect(v({ numCourses: 3, prerequisites: [[1, 1]] })).toEqual({
      ok: false,
      errors: { prerequisites: MESSAGES.selfLoop },
    });
    expect(
      v({
        numCourses: 3,
        prerequisites: [
          [1, 0],
          [1, 0],
        ],
      }),
    ).toEqual({ ok: false, errors: { prerequisites: MESSAGES.duplicate } });
    expect(v({ numCourses: 3, prerequisites: [[1]] })).toEqual({
      ok: false,
      errors: { prerequisites: MESSAGES.pairsFormat },
    });
    expect(v({ numCourses: 3, prerequisites: 'x' })).toEqual({
      ok: false,
      errors: { prerequisites: MESSAGES.pairsFormat },
    });
    expect(v(null)).toMatchObject({ ok: false });
  });
});

describe('course-schedule dfs-cycle code highlight (one line per step)', () => {
  it('back-edge and return each tag exactly one line in every language, so one line lights up', () => {
    for (const lang of ['python', 'javascript', 'typescript'] as const) {
      const file = join(DEFAULT_CONTENT_DIR, 'problems/course-schedule', `dfs-cycle.${LANGUAGE_EXTENSIONS[lang]}`);
      const { lines } = parseSnippet(readFileSync(file, 'utf8'), lang);
      for (const key of ['back-edge', 'return']) {
        expect(
          lines.filter((l) => l.steps.includes(key)),
          `${lang} ${key}`,
        ).toHaveLength(1);
      }
    }
  });
});
