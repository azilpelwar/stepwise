/**
 * Number of Islands · depth-first flood fill (default). Signature "ink that runs deep first" (§9 P08): panels `grid`
 * and `calls`. The scan walks the map row by row; unvisited land ticks the island count and starts a flood that
 * follows one path as deep as it can (the path overlay through the open `visit` calls, drawn segment by segment with
 * `connect`), backing up at dead ends (water, or land already marked); visited cells take the island number.
 * Calls on cells outside the map return before any marker line, so they get no frame. Counter: cells visited.
 */
import type { CallFrame, CallStackViewState } from '../../engine/schemas/calls';
import { gridCellId, type GridPointer } from '../../engine/schemas/grid';
import type { Frame, Json, Tracer, VisualState } from '../../engine/types';
import { DIRECTIONS, asIslands, at, gridPanel, inside, isLand, plural, type CellExtras } from './model';

export const DFS_COUNTER = 'cells visited';
const FN = 'visit';

type Call = { id: string; r: number; c: number; probe?: 'water' | 'seen' };

export const traceDfs: Tracer = (input) => {
  const { grid } = asIslands(input);
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  const frames: Frame[] = [];
  const island = new Map<string, number>();
  const stack: Call[] = [];
  let calls = 0;
  let count = 0;
  let visited = 0;
  let scan: { r: number; c: number } | null = null;

  const top = (): Call | undefined => stack[stack.length - 1];
  const cellState = (final: boolean) => {
    const t = top();
    return (r: number, c: number): CellExtras => {
      const id = gridCellId(r, c);
      const label = island.get(id);
      let state: VisualState = 'default';
      if (final) state = isLand(grid, r, c) ? 'found' : 'default';
      else if (t && t.r === r && t.c === c) state = t.probe ? 'compare' : 'active';
      else if (label !== undefined) state = label === count && stack.length > 0 ? 'range' : 'done';
      else if (scan && scan.r === r && scan.c === c && stack.length === 0) state = 'compare';
      return label === undefined ? { state } : { state, label };
    };
  };
  const callsPanel = (): CallStackViewState => ({
    kind: 'calls',
    frames: stack.map((call, d): CallFrame => {
      const frame: CallFrame = {
        id: call.id,
        fn: FN,
        args: `${call.r}, ${call.c}`,
        state: d === stack.length - 1 ? 'active' : 'default',
      };
      if (call.probe) frame.note = call.probe === 'water' ? 'water' : 'seen';
      return frame;
    }),
  });
  const push = (f: Omit<Frame, 'counter' | 'panels' | 'vars'>, final = false) => {
    const t = top();
    const pointers: GridPointer[] = [];
    if (scan && !final) pointers.push({ name: '(r, c)', r: scan.r, c: scan.c, primary: stack.length === 0 });
    if (t && !final) pointers.push({ name: '(row, col)', r: t.r, c: t.c, primary: true });
    const path = stack.filter((s) => !s.probe).map((s) => gridCellId(s.r, s.c));
    frames.push({
      ...f,
      panels: {
        grid: gridPanel(grid, cellState(final), {
          pointers,
          ...(final ? {} : { path: { cells: path, state: 'compare' as const } }),
        }),
        calls: callsPanel(),
      },
      vars: [
        ['count', count],
        ['r', scan ? scan.r : '—'],
        ['c', scan ? scan.c : '—'],
        ['row', t ? t.r : '—'],
        ['col', t ? t.c : '—'],
      ] as Array<[string, Json]>,
      counter: { label: DFS_COUNTER, value: visited },
    });
  };
  const call = (r: number, c: number, probe?: Call['probe']) => {
    stack.push({ id: `v${calls}`, r, c, ...(probe ? { probe } : {}) });
    calls++;
  };

  /** `visit(r, c)` on unvisited land: mark it, then try the four neighbours in code order. */
  const visit = (r: number, c: number, from?: { r: number; c: number; of: string }) => {
    call(r, c);
    island.set(gridCellId(r, c), count);
    visited++;
    push({
      step: 'visit',
      narration: from
        ? `${at(r, c)}, ${from.of} ${at(from.r, from.c)}, is unvisited land: go deeper and mark it island ${count}.`
        : `${FN}${at(r, c)} marks it island ${count}, then tries below, above, right and left, going as deep as it can.`,
    });
    for (const [dr, dc, dir, of] of DIRECTIONS) {
      const nr = r + dr;
      const nc = c + dc;
      if (!inside(grid, nr, nc)) continue;
      if (isLand(grid, nr, nc) && !island.has(gridCellId(nr, nc))) {
        visit(nr, nc, { r, c, of });
        continue;
      }
      const water = !isLand(grid, nr, nc);
      call(nr, nc, water ? 'water' : 'seen');
      push({
        step: 'dead-end',
        narration: water
          ? `${at(nr, nc)} ${dir} is water: a dead end. Back to ${at(r, c)}.`
          : `${at(nr, nc)} ${dir} is already island ${island.get(gridCellId(nr, nc))}: a dead end. Back to ${at(r, c)}.`,
      });
      stack.pop();
    }
    stack.pop();
  };

  push({
    step: 'init',
    narration: `Scan the ${rows} × ${cols} map row by row. No islands yet: count = 0.`,
  });

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      scan = { r, c };
      const id = gridCellId(r, c);
      if (!isLand(grid, r, c)) {
        push({ step: 'scan', narration: `${at(r, c)} is water: nothing to count. Move on.` });
        continue;
      }
      if (island.has(id)) {
        push({
          step: 'scan',
          narration: `${at(r, c)} is land already marked as island ${island.get(id)}: it was counted. Move on.`,
        });
        continue;
      }
      push({ step: 'scan', narration: `${at(r, c)} is land that no flood has reached yet.` });
      count++;
      push({
        step: 'new-island',
        narration: `So it starts a new island: count = ${count}. Flood it now so none of its cells is counted again.`,
        keyMoment: { label: 'New island' },
      });
      const before = visited;
      visit(r, c);
      const last = frames[frames.length - 1] as Frame;
      last.narration = `${last.narration} Island ${count} is sealed: ${plural(visited - before, 'cell', 'cells')}.`;
      last.keyMoment = { label: 'Island sealed' };
    }
  }

  scan = null;
  push(
    {
      step: 'return',
      narration:
        count === 0
          ? 'The scan found no land at all: return 0.'
          : `Every cell is scanned: ${plural(count, 'island', 'islands')}, ${plural(visited, 'land cell', 'land cells')} visited once each. Return ${count}.`,
      ...(count === 0 ? { keyMoment: { label: 'No land at all' } } : {}),
      result: count,
    },
    true,
  );
  return frames;
};
