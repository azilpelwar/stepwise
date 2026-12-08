/**
 * Player help panel (CR-5.6): the keyboard shortcuts (FR-24..FR-28) and the legend of visual states (SPEC §6.1,
 * VS-3), opened from the "?" button on the player. These lived on the About page before CR-5; About keeps one line
 * pointing here.
 */
import { useState } from 'react';
import { DataTable, Dialog, Kbd, type Column } from '@/components/ui';
import { ArrayView } from '@/viz/primitives';
import type { ArrayViewState } from '@/viz/engine/schemas/array';
import type { VisualState } from '@/viz/engine/types';

/* ---------- Player shortcuts (FR-24 to FR-28) ---------- */

interface Shortcut {
  keys: string[][];
  action: string;
}

/** Keys exactly as SPEC FR-24..FR-28 list them. Each inner array is one combination. */
const SHORTCUTS: Shortcut[] = [
  { keys: [['Space']], action: 'Play or pause (Replay at the last step)' },
  { keys: [['←'], ['→']], action: 'Step back or forward one step' },
  { keys: [['Home'], ['End']], action: 'Jump to the start or the end' },
  {
    keys: [
      ['Shift', '←'],
      ['Shift', '→'],
    ],
    action: 'Previous or next key moment (chapters in stage 1)',
  },
  { keys: [['←'], ['→']], action: 'With the scrubber focused: move along the scrubber' },
];

function KeyCombos({ keys }: { keys: string[][] }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {keys.map((combo, i) => (
        <span key={combo.join('+')} className="inline-flex items-center gap-1.5">
          {i > 0 && <span className="text-ds-muted">/</span>}
          {combo.map((k, j) => (
            <span key={k} className="inline-flex items-center gap-1">
              {j > 0 && <span className="text-ds-muted">+</span>}
              <Kbd>{k}</Kbd>
            </span>
          ))}
        </span>
      ))}
    </span>
  );
}

const shortcutColumns: Column<Shortcut>[] = [
  { key: 'keys', header: 'Keys', cell: (s) => <KeyCombos keys={s.keys} /> },
  { key: 'action', header: 'Action', cell: (s) => s.action },
];

/* ---------- Legend of visual states (SPEC §6.1, VS-3) ---------- */

interface LegendItem {
  key: string;
  name: string;
  meaning: string;
  cue: string;
  view: ArrayViewState;
}

const one = (state: VisualState, value = 7): ArrayViewState => ({
  kind: 'array',
  cells: [{ value, state }],
  pointers: [],
  ranges: [],
  arcs: [],
});

const LEGEND: LegendItem[] = [
  { key: 'default', name: 'default', meaning: 'Untouched', cue: 'Plain card with a border', view: one('default') },
  { key: 'active', name: 'active', meaning: 'Processed this step', cue: 'Filled, with a ring', view: one('active') },
  { key: 'compare', name: 'compare', meaning: 'Being read or compared', cue: 'Heavier outline', view: one('compare') },
  {
    key: 'range',
    name: 'range',
    meaning: 'Inside the current window, segment or sorted half',
    cue: 'Band with bracket ends',
    view: {
      kind: 'array',
      cells: [
        { value: 2, state: 'range' },
        { value: 5, state: 'range' },
      ],
      pointers: [],
      ranges: [{ from: 0, to: 1, state: 'range' }],
      arcs: [],
    },
  },
  {
    key: 'done',
    name: 'done',
    meaning: 'Processed, no longer relevant',
    cue: 'Grey fill, lighter text',
    view: one('done'),
  },
  { key: 'found', name: 'found', meaning: 'Part of the answer', cue: 'Check badge', view: one('found') },
  {
    key: 'rejected',
    name: 'rejected',
    meaning: 'Ruled out or invalid',
    cue: 'Dashed outline, value struck through',
    view: one('rejected'),
  },
  {
    key: 'ghost',
    name: 'ghost',
    meaning: 'Best so far, kept for reference',
    cue: 'Dashed outline and a "best" label',
    view: one('ghost'),
  },
  {
    key: 'new',
    name: 'new',
    meaning: 'Just inserted, for one step',
    cue: 'Tinted fill with an accent border',
    view: one('new'),
  },
  {
    key: 'pointer',
    name: 'pointer tag',
    meaning: 'A variable pointing at an element, named exactly as in the code',
    cue: 'The main pointer is highlighted; two on one element stack',
    view: {
      kind: 'array',
      cells: [
        { value: 3, state: 'default' },
        { value: 8, state: 'default' },
      ],
      pointers: [
        { name: 'i', index: 0, primary: true },
        { name: 'j', index: 1 },
      ],
      ranges: [],
      arcs: [],
    },
  },
];

function LegendVisual({ view }: { view: ArrayViewState }) {
  return (
    <div aria-hidden="true" className="w-[120px] shrink-0 overflow-hidden">
      <ArrayView state={view} noPointerRow />
    </div>
  );
}

/* ---------- The panel ---------- */

export function PlayerHelpContent() {
  return (
    <div className="space-y-6">
      <section aria-labelledby="help-shortcuts">
        <h3 id="help-shortcuts" className="font-medium text-ds-text">
          Player shortcuts
        </h3>
        <p className="mt-1 text-sm text-ds-muted">
          Shortcuts are ignored while you type in a field. Space is ignored when a button has focus, so it presses that
          button instead.
        </p>
        <div className="mt-3 overflow-hidden rounded-ds-md border border-ds-border">
          <DataTable
            caption="Player keyboard shortcuts"
            columns={shortcutColumns}
            rows={SHORTCUTS}
            rowKey={(s) => s.action}
          />
        </div>
      </section>
      <section aria-labelledby="help-legend">
        <h3 id="help-legend" className="font-medium text-ds-text">
          What the colours and marks mean
        </h3>
        <p className="mt-1 text-sm text-ds-muted">
          Every element in an animation is in one of these states. Each has a shape or text cue as well as a colour.
        </p>
        <ul className="mt-3 grid gap-x-6 gap-y-4 sm:grid-cols-2">
          {LEGEND.map((item) => (
            <li key={item.key} className="flex items-center gap-4" data-legend={item.key}>
              <LegendVisual view={item.view} />
              <div className="min-w-0">
                <p className="font-mono text-[13.5px] font-medium text-ds-text">{item.name}</p>
                <p className="text-sm text-ds-text">{item.meaning}</p>
                <p className="text-[13px] text-ds-muted">{item.cue}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** The "?" button on the player and the dialog it opens. */
export function PlayerHelpButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="sw-help"
        aria-label="Player help"
        aria-haspopup="dialog"
        title="Player help"
        onClick={() => setOpen(true)}
        data-testid="player-help"
      >
        ?
      </button>
      {open && (
        <Dialog open={open} onClose={() => setOpen(false)} title="Player help" size="lg">
          <PlayerHelpContent />
        </Dialog>
      )}
    </>
  );
}
