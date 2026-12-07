/**
 * Step-marker reader for content snippets (SPEC §7.3, D-008), used by the engine checks to read
 * `content/problems/<slug>/<approach>.{py,js,ts}` directly in Vitest.
 *
 * - Marker at the end of a line: Python `code  #@ key1, key2`, JS/TS `code;  //@ key1, key2`. A marker needs code
 *   before it on the same line; a `#@` / `//@` inside a string literal (also a multi-line one) is not a marker. Keys
 *   match `^[a-z0-9-]+$`. These rules match src/content/tokenize.ts (parity test: test/snippet-parity.test.ts).
 * - Regions `#region helpers` … `#endregion` (Python) and `//#region helpers` … `//#endregion` (JS/TS), likewise
 *   `definitions`, are collapsed blocks: their marker lines are dropped, their lines keep their step keys but are
 *   tagged with the region and their keys are left out of `stepKeys` (the key checks EN-13/EN-14).
 */
import type { Language } from './types';

export type SnippetRegion = 'helpers' | 'definitions';

export type SnippetLine = { text: string; steps: string[]; region: SnippetRegion | null };

export type ParsedSnippet = {
  lines: SnippetLine[];
  /** Keys outside regions, in first-seen order. These are the ones EN-13/EN-14 check. */
  stepKeys: string[];
  /** Keys found inside helper/definition regions. */
  regionStepKeys: string[];
  /** The code without markers and region lines (what "Copy code" copies, FR-36). */
  code: string;
};

export const LANGUAGE_EXTENSIONS: Record<Language, string> = { python: 'py', javascript: 'js', typescript: 'ts' };

/** Same key rule as the content loader (src/content/tokenize.ts STEP_KEY): `^[a-z0-9-]+$`. */
export const STEP_KEY = /^[a-z0-9-]+$/;

/** The marker opener and, from the opener on, the marker body; the same rules as src/content/tokenize.ts. */
const MARKER_OPEN: Record<Language, string> = { python: '#@', javascript: '//@', typescript: '//@' };
const MARKER_BODY: Record<Language, RegExp> = {
  python: /^#@\s*([^\s#].*?)\s*$/,
  javascript: /^\/\/@\s*([^\s/].*?)\s*$/,
  typescript: /^\/\/@\s*([^\s/].*?)\s*$/,
};

export class SnippetError extends Error {}

/** Multi-line state: inside a Python triple-quoted string, a JS/TS template literal or a JS/TS block comment. */
type ScanState = 'code' | '"""' | "'''" | '`' | '*/';

/** Reads to the closing `quote` from `i`, honouring backslash escapes. Returns the index after it, or -1. */
function closeAt(line: string, i: number, quote: string): number {
  while (i < line.length) {
    if (line[i] === '\\') {
      i += 2;
      continue;
    }
    if (line.startsWith(quote, i)) return i + quote.length;
    i++;
  }
  return -1;
}

/** Per character: c = code, s = inside a string literal, m = inside a comment. */
type CharKind = 'c' | 's' | 'm';

/** Classifies every character of a line as code, string or comment, carrying multi-line state. */
function scanLine(language: Language, line: string, state: ScanState): { kinds: CharKind[]; state: ScanState } {
  const kinds = new Array<CharKind>(line.length).fill('c');
  const isPy = language === 'python';
  let i = 0;
  const mark = (to: number, kind: CharKind) => {
    for (let k = i; k < to; k++) kinds[k] = kind;
    i = to;
  };
  const string = (from: number, quote: string, multiLine: boolean): ScanState | null => {
    const end = closeAt(line, from, quote);
    mark(end === -1 ? line.length : end, 's');
    return end === -1 && multiLine ? (quote as ScanState) : null;
  };
  if (state === '*/') {
    const end = line.indexOf('*/');
    if (end === -1) {
      mark(line.length, 'm');
      return { kinds, state };
    }
    mark(end + 2, 'm');
  } else if (state !== 'code') {
    const next = string(0, state, true);
    if (next) return { kinds, state: next };
  }
  while (i < line.length) {
    const rest = line.slice(i);
    if (isPy ? rest.startsWith('#') : rest.startsWith('//')) {
      mark(line.length, 'm');
      break;
    }
    if (!isPy && rest.startsWith('/*')) {
      const end = line.indexOf('*/', i + 2);
      if (end === -1) {
        mark(line.length, 'm');
        return { kinds, state: '*/' };
      }
      mark(end + 2, 'm');
      continue;
    }
    const triple = isPy && (rest.startsWith('"""') || rest.startsWith("'''")) ? rest.slice(0, 3) : null;
    if (triple) {
      const next = string(i + 3, triple, true);
      if (next) return { kinds, state: next };
      continue;
    }
    const c = line[i]!;
    if (c === '"' || c === "'" || (!isPy && c === '`')) {
      const next = string(i + 1, c, c === '`');
      if (next) return { kinds, state: next };
      continue;
    }
    i++;
  }
  return { kinds, state: 'code' };
}

/**
 * The source with every comment and string literal blanked out (replaced by spaces), so identifier checks (EN-15) see
 * only code. Line structure is kept.
 */
export function codeOnly(source: string, language: Language): string {
  let state: ScanState = 'code';
  return source
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => {
      const scanned = scanLine(language, line, state);
      state = scanned.state;
      return line
        .split('')
        .map((ch, k) => (scanned.kinds[k] === 'c' ? ch : ' '))
        .join('');
    })
    .join('\n');
}

/** The first step marker on the line outside a string literal, or null. */
function findMarker(language: Language, line: string, kinds: CharKind[]): { index: number; keys: string } | null {
  const opener = MARKER_OPEN[language];
  for (let j = line.indexOf(opener); j !== -1; j = line.indexOf(opener, j + 1)) {
    if (kinds[j] === 's') continue;
    if (j > 0 && !/\s/.test(line[j - 1]!)) continue;
    const m = MARKER_BODY[language].exec(line.slice(j));
    if (m) return { index: j, keys: m[1]! };
  }
  return null;
}

export function parseSnippet(source: string, language: Language): ParsedSnippet {
  // Python: `#region helpers` / `#endregion`; JS/TS: `//#region helpers` / `//#endregion`.
  const regionPrefix = language === 'python' ? '#' : '\\/\\/#';
  const startRe = new RegExp(`^\\s*${regionPrefix}region\\s+(helpers|definitions)\\s*$`);
  const endRe = new RegExp(`^\\s*${regionPrefix}endregion\\s*$`);

  const lines: SnippetLine[] = [];
  const stepKeys: string[] = [];
  const regionStepKeys: string[] = [];
  let region: SnippetRegion | null = null;
  let scan: ScanState = 'code';

  const raw = source.replace(/\r\n?/g, '\n').split('\n');
  if (raw.length > 0 && raw[raw.length - 1] === '') raw.pop();

  raw.forEach((line, n) => {
    const start = startRe.exec(line);
    if (start) {
      if (region) throw new SnippetError(`line ${n + 1}: nested region`);
      region = start[1] as SnippetRegion;
      return;
    }
    if (endRe.test(line)) {
      if (!region) throw new SnippetError(`line ${n + 1}: #endregion without #region`);
      region = null;
      return;
    }
    let text = line;
    let steps: string[] = [];
    const masked = scanLine(language, line, scan);
    const m = findMarker(language, line, masked.kinds);
    if (m) {
      text = line.slice(0, m.index);
      if (text.trim() === '') throw new SnippetError(`line ${n + 1}: step marker must follow code on the same line`);
      steps = m.keys.split(',').map((k) => k.trim());
      for (const k of steps) {
        if (!STEP_KEY.test(k)) throw new SnippetError(`line ${n + 1}: invalid step key "${k}"`);
      }
      steps = [...new Set(steps)];
    }
    scan = masked.state;
    text = text.replace(/\s+$/, '');
    const bucket = region ? regionStepKeys : stepKeys;
    for (const k of steps) if (!bucket.includes(k)) bucket.push(k);
    lines.push({ text, steps, region });
  });
  if (region) throw new SnippetError(`region "${region as string}" is not closed`);

  return { lines, stepKeys, regionStepKeys, code: lines.map((l) => l.text).join('\n') + '\n' };
}
