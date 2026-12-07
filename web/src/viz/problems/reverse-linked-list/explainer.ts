/**
 * Reverse Linked List explainer (FR-14, FR-15, §9 P06): what, never how. Input (nodes enter with arrows and
 * scenario names; then the null terminal) → Goal (the same nodes with arrows pointing the other way, as a dashed
 * ghost preview) → Answer (arrows reversed; then the output list rises below) → Watch out ("Return the new head:
 * the old last node.").
 */
import type { VisualState } from '../../engine/types';
import type { ProblemExplainer, ProblemExplainerFrame } from '../types';
import { asReverse, chain, forwardNext, headNames, listPanel, nodeId, nodeLabel, plural, reversedNext } from './model';

export const explainReverse: ProblemExplainer = ({ input, scenario, watchOut }) => {
  const { head: values } = asReverse(input);
  const names = headNames(scenario?.names, values);
  const n = values.length;
  const meaning = scenario?.mapping.find(([from]) => from === 'head')?.[1];
  const label = (k: number) => nodeLabel(values[k] as number, names[k]);
  const reversed = [...values].reverse();
  const forward = forwardNext(n);
  const back = reversedNext(n);
  const head = (index: number) => [{ name: 'head', index, primary: true }];
  const all = (s: VisualState) => () => s;
  const preview = values.map((_, k) => ({ from: nodeId(k), to: k > 0 ? nodeId(k - 1) : null }));

  const frames: ProblemExplainerFrame[] = [
    {
      chapter: 'input',
      narration:
        n === 0
          ? 'head is null: this list has no nodes at all.'
          : meaning
            ? `head starts a list of ${meaning}: ${plural(n, 'node', 'nodes')}, each pointing to the next.`
            : `head is the first of ${plural(n, 'node', 'nodes')}. Each node points to the next one.`,
      panels: { list: listPanel(values, forward, all('default'), names, { pointers: head(0) }) },
      enter: true,
      goal: '',
    },
    {
      chapter: 'input',
      narration:
        n === 0
          ? 'With no nodes, head itself is null: the list ends before it starts.'
          : `The last node, ${label(n - 1)}, points to null: that marks the end.`,
      panels: {
        list: listPanel(values, forward, (k) => (k === n - 1 ? 'compare' : 'default'), names, { pointers: head(0) }),
      },
      goal: '',
    },
    {
      chapter: 'goal',
      narration:
        scenario?.narration.goal ??
        (n === 0
          ? 'Reverse the list. With no nodes, there are no arrows to turn.'
          : 'Make every arrow point the other way, so the last node comes first.'),
      panels: { list: listPanel(values, forward, all('compare'), names, { pointers: head(0), preview }) },
      goal: chain(reversed),
    },
    {
      chapter: 'answer',
      narration:
        n === 0
          ? 'Nothing changes: the reversed empty list is still empty.'
          : n === 1
            ? `One node: ${label(0)} is already its own reverse.`
            : `Now ${label(n - 1)} comes first and ${label(0)} points to null.`,
      panels: {
        list: listPanel(
          values,
          back,
          all('found'),
          names,
          { pointers: head(n === 0 ? 0 : n - 1) },
          n === 1 ? ['end'] : [],
        ),
      },
      goal: '',
    },
    {
      chapter: 'answer',
      narration:
        scenario?.narration.answer ??
        (n === 0 ? 'Return null, the empty list.' : `Return the new head. The list now reads ${chain(reversed)}.`),
      panels: {
        list: listPanel(
          values,
          back,
          all('found'),
          names,
          { pointers: head(n === 0 ? 0 : n - 1) },
          n === 1 ? ['end'] : [],
        ),
      },
      output: reversed,
      goal: '',
    },
  ];

  // Without a watchOut the Answer chapter gets one more beat (FR-14's 6-frame minimum): the arrows turn first, then
  // the head moves to the old last node, then the output list rises (§9 P06).
  if (!watchOut) {
    frames.splice(3, 0, {
      chapter: 'answer',
      narration:
        n === 0
          ? 'There are no arrows to turn.'
          : n === 1
            ? `${label(0)} has no arrow to another node, so there is nothing to turn.`
            : 'Every arrow now points the other way.',
      panels: { list: listPanel(values, back, all('done'), names, {}, n === 1 ? ['end'] : []) },
      goal: '',
    });
  }

  if (watchOut) {
    frames.push({
      chapter: 'watch-out',
      narration: scenario?.narration.watchOut ?? 'Return the new head: the old last node.',
      panels: {
        list: listPanel(
          values,
          back,
          (k) => (n > 1 && k === 0 ? 'rejected' : k === n - 1 ? 'found' : 'default'),
          names,
          {
            pointers:
              n === 0
                ? [{ name: 'new head', index: 0, primary: true }]
                : n === 1
                  ? [{ name: 'new head', index: 0, primary: true }]
                  : [
                      { name: 'new head', index: n - 1, primary: true },
                      { name: 'old head', index: 0 },
                    ],
          },
          n === 1 ? ['end'] : [],
        ),
      },
      output: reversed,
      goal: '',
    });
  }
  return frames;
};
