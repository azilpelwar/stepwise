/**
 * Number of Islands · breadth-first flood fill. Signature "ripples outward" (§9 P08): panels `grid` and `queue`. The
 * same row-by-row scan; on new land the cell `fly`s into the queue, and each dequeued cell queues its unvisited land
 * neighbours (each `fly`s from the grid into the back of the queue), so cells are reached in rings by distance from
 * the island's first cell (the ring index shows small in each cell). Counter: cells visited (dequeued). Both
 * approaches take O(m·n) time, so the final "Same answer, … memory" compares the queue's peak size with the
 * depth-first approach's deepest call stack (D-025).
 */
import { gridCellId, type GridPointer } from '../../engine/schemas/grid';
import type { QueueItem, QueueViewState } from '../../engine/schemas/queue';
import type { Effect, Frame, Json, Tracer, VisualState } from '../../engine/types';
import {
  DIRECTIONS,
  asIslands,
  at,
  cellsJson,
  dfsPeakDepth,
  gridPanel,
  inside,
  isLand,
  plural,
  type Cell,
  type CellExtras,
} from './model';

export const BFS_COUNTER = 'cells visited';

/** "Same answer, more|less|same memory" (D-025). */
export function memoryLabel(mine: number, optimal: number): string {
  return `Same answer, ${mine > optimal ? 'more' : mine < optimal ? 'less' : 'same'} memory`;
}

export const traceBfs: Tracer = (input) => {
  const { grid } = asIslands(input);
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  const frames: Frame[] = [];
  const island = new Map<string, number>();
  const ring = new Map<string, number>();
  const queue: Cell[] = [];
  let count = 0;
  let visited = 0;
  let peak = 0;
  let scan: { r: number; c: number } | null = null;
  let current: Cell | null = null;
  const depth = dfsPeakDepth(grid);

  const queued = () => new Set(queue.map(([r, c]) => gridCellId(r, c)));
  const cellState = (final: boolean, entering?: string) => {
    const waiting = queued();
    return (r: number, c: number): CellExtras => {
      const id = gridCellId(r, c);
      const label = island.get(id);
      let state: VisualState = 'default';
      if (final) state = isLand(grid, r, c) ? 'found' : 'default';
      else if (id === entering) state = 'new';
      else if (current && current[0] === r && current[1] === c) state = 'active';
      else if (waiting.has(id)) state = 'compare';
      else if (label !== undefined) state = label === count && current !== null ? 'range' : 'done';
      else if (scan && scan.r === r && scan.c === c && current === null) state = 'compare';
      const out: CellExtras = { state };
      if (label !== undefined) out.label = label;
      const d = ring.get(id);
      if (d !== undefined) out.ring = d;
      return out;
    };
  };
  const queuePanel = (leaving?: Cell, entering?: string): QueueViewState => {
    const item = ([r, c]: Cell, state: VisualState, exit?: boolean): QueueItem => {
      const it: QueueItem = { id: gridCellId(r, c), value: `${r},${c}`, state };
      if (exit) it.exit = true;
      return it;
    };
    return {
      kind: 'queue',
      items: [
        ...(leaving ? [item(leaving, 'active', true)] : []),
        ...queue.map((cell) => item(cell, gridCellId(cell[0], cell[1]) === entering ? 'new' : 'default')),
      ],
    };
  };
  const push = (
    f: Omit<Frame, 'counter' | 'panels' | 'vars'>,
    opts: { leaving?: Cell; entering?: string; final?: boolean } = {},
  ) => {
    peak = Math.max(peak, queue.length);
    const final = opts.final === true;
    const pointers: GridPointer[] = [];
    if (scan && !final) pointers.push({ name: '(r, c)', r: scan.r, c: scan.c, primary: current === null });
    if (current && !final) pointers.push({ name: '(row, col)', r: current[0], c: current[1], primary: true });
    frames.push({
      ...f,
      panels: {
        grid: gridPanel(grid, cellState(final, opts.entering), { pointers }),
        queue: queuePanel(opts.leaving, opts.entering),
      },
      vars: [
        ['count', count],
        ['r', scan ? scan.r : '—'],
        ['c', scan ? scan.c : '—'],
        ['row', current ? current[0] : '—'],
        ['col', current ? current[1] : '—'],
        ['queue', cellsJson(queue)],
      ] as Array<[string, Json]>,
      counter: { label: BFS_COUNTER, value: visited },
    });
  };
  const fly = (r: number, c: number): Effect[] => [
    {
      kind: 'fly',
      from: { panel: 'grid', id: gridCellId(r, c) },
      to: { panel: 'queue', id: gridCellId(r, c) },
      label: `${r},${c}`,
    },
  ];

  push({
    step: 'init',
    narration: `Scan the ${rows} × ${cols} map row by row. No islands yet: count = 0, and the queue is empty.`,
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
      island.set(id, count);
      ring.set(id, 0);
      queue.push([r, c]);
      push(
        {
          step: 'new-island',
          narration: `So it starts island ${count}: count = ${count}. Mark it (ring 0) and queue it; the flood spreads from here.`,
          keyMoment: { label: 'New island' },
          effects: fly(r, c),
        },
        { entering: id },
      );
      const before = visited;
      while (queue.length > 0) {
        const cell = queue.shift() as Cell;
        current = cell;
        visited++;
        const [cr, cc] = cell;
        const d = ring.get(gridCellId(cr, cc)) ?? 0;
        push(
          {
            step: 'dequeue',
            narration:
              d === 0
                ? `Take ${at(cr, cc)} from the front: ring 0, the first cell of island ${count}.`
                : `Take ${at(cr, cc)} from the front: ring ${d}, ${plural(d, 'step', 'steps')} from island ${count}'s first cell.`,
          },
          { leaving: cell },
        );
        for (const [dr, dc, dir] of DIRECTIONS) {
          const nr = cr + dr;
          const nc = cc + dc;
          const nid = gridCellId(nr, nc);
          if (!inside(grid, nr, nc) || !isLand(grid, nr, nc) || island.has(nid)) continue;
          island.set(nid, count);
          ring.set(nid, d + 1);
          queue.push([nr, nc]);
          push(
            {
              step: 'enqueue',
              narration: `${at(nr, nc)} ${dir} is unvisited land: mark it island ${count}, ring ${d + 1}, and queue it.`,
              effects: fly(nr, nc),
            },
            { entering: nid },
          );
        }
      }
      const last = frames[frames.length - 1] as Frame;
      last.narration = `${last.narration} The queue is empty: island ${count} is sealed, ${plural(visited - before, 'cell', 'cells')}.`;
      last.keyMoment = { label: 'Island sealed' };
      current = null;
    }
  }

  scan = null;
  push(
    {
      step: 'return',
      narration:
        count === 0
          ? 'The scan found no land at all, so the queue was never used: return 0.'
          : `Every cell is scanned: ${plural(count, 'island', 'islands')}, ${plural(visited, 'land cell', 'land cells')} visited once each. Return ${count}.`,
      keyMoment: { label: memoryLabel(peak, depth) },
      compare: {
        mine: peak,
        optimal: depth,
        mineLabel: `Breadth-first · ${plural(peak, 'cell', 'cells')} queued at most`,
        optimalLabel: `Depth-first · ${plural(depth, 'call', 'calls')} deep`,
      },
      result: count,
    },
    { final: true },
  );
  return frames;
};
