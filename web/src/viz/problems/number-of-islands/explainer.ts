/**
 * Number of Islands explainer (FR-14, FR-15, §9 P08): what, never how. Input (the grid fades in: land filled, water
 * empty; then the land cells) → Goal ("Count groups of land connected up, down, left or right": every touching pair
 * of land joined by a line) → Answer (each island gets its number; then the output count) → Watch out (a diagonal
 * pair of land from two islands drawn `rejected`: "diagonals don't connect"; with one island only the corner link is
 * rejected, "corner only").
 */
import { gridCellId, type GridLink } from '../../engine/schemas/grid';
import type { ProblemExplainer, ProblemExplainerFrame } from '../types';
import { asIslands, gridPanel, isLand, islandsOf, plural, type CellExtras } from './model';

const GOAL = 'Count groups of land connected up, down, left or right.';
const WATCH_OUT = "Only up, down, left and right connect. Diagonals don't.";

export const explainIslands: ProblemExplainer = ({ input, scenario, watchOut }) => {
  const { grid } = asIslands(input);
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  const islands = islandsOf(grid);
  const label = new Map<string, number>();
  islands.forEach((cells, k) => cells.forEach(([r, c]) => label.set(gridCellId(r, c), k + 1)));
  const land = label.size;
  const count = islands.length;
  const sizesLine = `Each group of touching land gets its own number: ${islands.map((cells, k) => `island ${k + 1} has ${plural(cells.length, 'cell', 'cells')}`).join(', ')}.`;
  const meaning = scenario?.mapping.find(([from]) => from === 'grid')?.[1];

  const plain = (): CellExtras => ({ state: 'default' });
  const landIs =
    (state: CellExtras['state']) =>
    (r: number, c: number): CellExtras => ({ state: isLand(grid, r, c) ? state : 'default' });
  const labelled = (r: number, c: number): CellExtras => {
    const l = label.get(gridCellId(r, c));
    return l === undefined ? { state: 'default' } : { state: 'found', label: l };
  };

  // Every pair of land cells side by side or one above the other.
  const touching: GridLink[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!isLand(grid, r, c)) continue;
      if (isLand(grid, r, c + 1)) touching.push({ from: gridCellId(r, c), to: gridCellId(r, c + 1), state: 'compare' });
      if (isLand(grid, r + 1, c)) touching.push({ from: gridCellId(r, c), to: gridCellId(r + 1, c), state: 'compare' });
    }
  }

  const frames: ProblemExplainerFrame[] = [
    {
      chapter: 'input',
      narration: meaning
        ? `grid is ${meaning}, ${rows} × ${cols} cells.`
        : `grid is a map of ${rows} × ${cols} cells: 1 is land, 0 is water. Outside the map is water too.`,
      panels: { grid: gridPanel(grid, plain) },
      enter: true,
      goal: '',
    },
    {
      chapter: 'input',
      narration:
        land === 0
          ? `All ${plural(rows * cols, 'cell is', 'cells are')} water: there is no land on this map.`
          : `${plural(land, 'cell is', 'cells are')} land, ${plural(rows * cols - land, 'is', 'are')} water.`,
      panels: { grid: gridPanel(grid, landIs('compare')) },
      goal: '',
    },
    {
      chapter: 'goal',
      narration:
        scenario?.narration.goal ??
        (land === 0
          ? 'Count the islands. With no land, there is nothing to group.'
          : 'Group land cells that touch along a side: each group is one island. Count the groups.'),
      panels: { grid: gridPanel(grid, landIs('compare'), { links: touching }) },
      goal: GOAL,
    },
    {
      chapter: 'answer',
      narration:
        count === 0
          ? 'No land means no islands.'
          : sizesLine.length <= 140
            ? sizesLine
            : `Each group of touching land gets its own number, 1 to ${count}.`,
      panels: { grid: gridPanel(grid, labelled) },
      goal: '',
    },
    {
      chapter: 'answer',
      narration:
        scenario?.narration.answer ??
        (count === 0
          ? 'Return 0: the map has no islands.'
          : `Return ${count}: the map holds ${plural(count, 'island', 'islands')}.`),
      panels: { grid: gridPanel(grid, labelled) },
      output: count,
      goal: '',
    },
  ];

  // Without a watchOut the Answer chapter gets one more beat (FR-14's 6-frame minimum): touching land joins up into
  // groups first, then each island gets its number, then the output count (§9 P08).
  if (!watchOut) {
    frames.splice(3, 0, {
      chapter: 'answer',
      narration:
        count === 0
          ? 'There is no land, so no group can form.'
          : `The touching land joins up into ${plural(count, 'separate group', 'separate groups')}.`,
      panels: {
        grid: gridPanel(grid, landIs('found'), { links: touching.map((l) => ({ ...l, state: 'found' as const })) }),
      },
      goal: '',
    });
  }

  if (watchOut) {
    // A pair of land cells that meet only at a corner; prefer one from two different islands.
    const diagonals: Array<{ from: string; to: string; apart: boolean }> = [];
    for (let r = 0; r + 1 < rows; r++) {
      for (let c = 0; c < cols; c++) {
        for (const dc of [1, -1]) {
          if (!isLand(grid, r, c) || !isLand(grid, r + 1, c + dc)) continue;
          const a = gridCellId(r, c);
          const b = gridCellId(r + 1, c + dc);
          diagonals.push({ from: a, to: b, apart: label.get(a) !== label.get(b) });
        }
      }
    }
    // Two islands meeting at a corner: both cells are drawn `rejected`. With no such pair (one island, Example 2) a
    // corner pair inside one island keeps its cells found (the answer frame shows them found) and only the link is
    // drawn rejected, labelled "corner only".
    const apart = diagonals.find((d) => d.apart);
    const pick = apart ?? diagonals[0];
    frames.push({
      chapter: 'watch-out',
      narration: scenario?.narration.watchOut ?? WATCH_OUT,
      panels: {
        grid: gridPanel(
          grid,
          (r, c) => {
            const id = gridCellId(r, c);
            const l = label.get(id);
            const state =
              apart && (id === apart.from || id === apart.to) ? 'rejected' : l === undefined ? 'default' : 'found';
            return l === undefined ? { state } : { state, label: l };
          },
          pick
            ? {
                links: [
                  {
                    from: pick.from,
                    to: pick.to,
                    state: 'rejected',
                    label: apart ? "diagonals don't connect" : 'corner only',
                  },
                ],
              }
            : {},
        ),
      },
      output: count,
      goal: pick ? "diagonals don't connect" : '',
    });
  }
  return frames;
};
