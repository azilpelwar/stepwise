/**
 * Longest Substring Without Repeating Characters (P04): explainer, the window-set and window-jump tracers with their
 * signatures, inputs and an independent reference. Same module shape as Two Sum (D-035).
 */
import '../../engine/schemas/hashmap';
import '../../engine/schemas/need';
import '../../engine/schemas/string';
import type { ProblemModule } from '../types';
import { explainLongestRun } from './explainer';
import { inputs } from './inputs';
import { explainerLayout, windowJumpLayout, windowSetLayout } from './layout';
import { POINTER_MOVES, asText, runDetails } from './model';
import { referenceLongestRun } from './reference';
import { traceWindowJump } from './window-jump.trace';
import { traceWindowSet } from './window-set.trace';

const longestSubstring: ProblemModule = {
  slug: 'longest-substring-without-repeating-characters',
  explainer: explainLongestRun,
  explainerLayout,
  approaches: {
    'window-set': {
      trace: traceWindowSet,
      panelKinds: { s: 'string', window: 'hashmap' },
      effectKinds: ['move', 'enter', 'exit', 'emphasize'],
      counterLabel: POINTER_MOVES,
      layout: windowSetLayout,
    },
    'window-jump': {
      trace: traceWindowJump,
      panelKinds: { s: 'string', jump: 'need', lastSeen: 'hashmap' },
      effectKinds: ['fly', 'move', 'connect'],
      counterLabel: POINTER_MOVES,
      layout: windowJumpLayout,
    },
  },
  inputs,
  reference: referenceLongestRun,
  leadPanel: 's',
  orderInsensitive: false,
  resultDetails: (input, result, names) => runDetails(asText(input), result, names),
};

export default longestSubstring;
