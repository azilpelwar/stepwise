/**
 * Valid Parentheses (P02): explainer, the remove-pairs and stack tracers with their signatures, inputs and an
 * independent reference. Same module shape as Two Sum (D-035).
 */
import '../../engine/schemas/stack';
import '../../engine/schemas/string';
import type { ProblemModule } from '../types';
import { explainValidParentheses } from './explainer';
import { inputs } from './inputs';
import { explainerLayout, removePairsLayout, stackLayout } from './layout';
import { analyze, asParens, listAt, plural } from './model';
import { referenceValidParentheses } from './reference';
import { REMOVE_PAIRS_COUNTER, traceRemovePairs } from './remove-pairs.trace';
import { STACK_COUNTER, traceStack } from './stack.trace';

/** Lines beside the result: why the string is or is not balanced. */
export function validParenthesesDetails(s: string): string[] {
  const { pairs, broken } = analyze(s);
  if (!broken)
    return [s.length === 0 ? 'empty string: nothing to match' : `all ${plural(pairs.length, 'pair', 'pairs')} matched`];
  if (broken.kind === 'mismatch') return [`index ${broken.close}: ${s[broken.close]} can't close ${s[broken.open]}`];
  if (broken.kind === 'stray') return [`index ${broken.close}: ${s[broken.close]} has nothing to close`];
  return [`never closed: ${listAt(s, broken.opens)}`];
}

const validParentheses: ProblemModule = {
  slug: 'valid-parentheses',
  explainer: explainValidParentheses,
  explainerLayout,
  approaches: {
    'remove-pairs': {
      trace: traceRemovePairs,
      panelKinds: { s: 'string' },
      effectKinds: ['emphasize', 'exit', 'move'],
      counterLabel: REMOVE_PAIRS_COUNTER,
      layout: removePairsLayout,
    },
    stack: {
      trace: traceStack,
      panelKinds: { s: 'string', stack: 'stack' },
      effectKinds: ['fly', 'enter', 'exit'],
      counterLabel: STACK_COUNTER,
      layout: stackLayout,
    },
  },
  inputs,
  reference: referenceValidParentheses,
  leadPanel: 's',
  orderInsensitive: false,
  resultDetails: (input, result) => (typeof result === 'boolean' ? validParenthesesDetails(asParens(input)) : []),
};

export default validParentheses;
