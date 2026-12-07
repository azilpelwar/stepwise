/**
 * Snippet tokenizer (D-008, FR-59, EN-12). Turns a source file with step markers into the API's line/token shape.
 *
 * - Step markers sit at the end of a line: `#@ a, b` (Python) or `//@ a, b` (JavaScript, TypeScript). The marker
 *   and the whitespace before it are removed; the keys go to the line's `steps`.
 * - `#region helpers` … `#endregion` (Python) or `//#region helpers` … `//#endregion` (JS/TS) blocks go to
 *   `helpers`; `definitions` likewise. The region marker lines themselves are dropped.
 * - Token classes: kw num str com id punct ws.
 */

export const LANGUAGES = ['python', 'javascript', 'typescript'] as const;
export type Language = (typeof LANGUAGES)[number];

export const LANGUAGE_EXTENSIONS: Record<Language, string> = { python: 'py', javascript: 'js', typescript: 'ts' };

export type TokenClass = 'kw' | 'num' | 'str' | 'com' | 'id' | 'punct' | 'ws';
export interface Token {
  t: TokenClass;
  v: string;
}
export interface CodeLine {
  tokens: Token[];
  steps: string[];
}
export interface CodeBlock {
  lines: CodeLine[];
}
export interface Snippet {
  lines: CodeLine[];
  helpers: CodeBlock | null;
  definitions: CodeBlock | null;
}

/** Thrown for malformed source (unclosed region, marker without code, ...); `field` names the line. */
export class SnippetError extends Error {
  constructor(
    readonly field: string,
    message: string,
  ) {
    super(message);
    this.name = 'SnippetError';
  }
}

export const STEP_KEY = /^[a-z0-9-]+$/;

// prettier-ignore
const PY_KEYWORDS = new Set([
  'False', 'None', 'True', 'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del',
  'elif', 'else', 'except', 'finally', 'for', 'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'nonlocal',
  'not', 'or', 'pass', 'raise', 'return', 'try', 'while', 'with', 'yield',
]);

// prettier-ignore
const JS_KEYWORDS = [
  'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default', 'delete', 'do',
  'else', 'export', 'extends', 'false', 'finally', 'for', 'function', 'if', 'import', 'in', 'instanceof', 'let',
  'new', 'null', 'of', 'return', 'static', 'super', 'switch', 'this', 'throw', 'true', 'try', 'typeof', 'undefined',
  'var', 'void', 'while', 'with', 'yield',
];
// prettier-ignore
const TS_ONLY = [
  'abstract', 'any', 'as', 'boolean', 'declare', 'enum', 'implements', 'interface', 'keyof', 'namespace', 'never',
  'number', 'private', 'protected', 'public', 'readonly', 'string', 'type', 'unknown',
];

const KEYWORDS: Record<Language, Set<string>> = {
  python: PY_KEYWORDS,
  javascript: new Set(JS_KEYWORDS),
  typescript: new Set([...JS_KEYWORDS, ...TS_ONLY]),
};

/** Multi-character operators kept as one punct token (longest first). */
// prettier-ignore
const OPERATORS = [
  '>>>=', '===', '!==', '**=', '//=', '>>=', '<<=', '>>>', '...', '&&=', '||=', '??=',
  '==', '!=', '<=', '>=', '=>', '->', '**', '//', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '&&', '||', '??',
  '?.', '<<', '>>', '++', '--', ':=',
];

/** The marker opener and, from the opener on, the marker body (keys, then optional trailing whitespace). */
const MARKER_OPEN: Record<Language, string> = { python: '#@', javascript: '//@', typescript: '//@' };
const MARKER_BODY: Record<Language, RegExp> = {
  python: /^#@\s*([^\s#].*?)\s*$/,
  javascript: /^\/\/@\s*([^\s/].*?)\s*$/,
  typescript: /^\/\/@\s*([^\s/].*?)\s*$/,
};

const REGION: Record<Language, { open: RegExp; close: RegExp }> = {
  python: { open: /^\s*#region\s+(\S+)\s*$/, close: /^\s*#endregion\s*$/ },
  javascript: { open: /^\s*\/\/#region\s+(\S+)\s*$/, close: /^\s*\/\/#endregion\s*$/ },
  typescript: { open: /^\s*\/\/#region\s+(\S+)\s*$/, close: /^\s*\/\/#endregion\s*$/ },
};

/**
 * Multi-line lexer state: inside a JS block comment, a JS/TS template literal or a Python triple-quoted string.
 */
export type LexState =
  { kind: 'code' } | { kind: 'block-comment' } | { kind: 'template' } | { kind: 'triple'; quote: string };

/** Index of the first step marker on the line that is not inside a string (given the state the line starts in). */
function findMarker(language: Language, raw: string, state: LexState): { index: number; keys: string } | null {
  const opener = MARKER_OPEN[language];
  let first = raw.indexOf(opener);
  if (first === -1) return null;
  const inString: boolean[] = [];
  for (const tok of tokenizeLine(language, raw, state).tokens) {
    for (let k = 0; k < tok.v.length; k++) inString.push(tok.t === 'str');
  }
  for (; first !== -1; first = raw.indexOf(opener, first + 1)) {
    if (inString[first]) continue;
    if (first > 0 && !/\s/.test(raw[first - 1]!)) continue;
    const m = MARKER_BODY[language].exec(raw.slice(first));
    if (m) return { index: first, keys: m[1]! };
  }
  return null;
}

/**
 * Splits a line's marker off. Returns the code without marker/trailing whitespace and the step keys. A `#@` / `//@`
 * inside a string literal (including one continued from earlier lines, per `state`) is not a marker.
 */
export function splitMarker(
  language: Language,
  raw: string,
  field: string,
  state: LexState = { kind: 'code' },
): { code: string; steps: string[] } {
  const m = findMarker(language, raw, state);
  if (!m) return { code: raw.trimEnd(), steps: [] };
  const code = raw.slice(0, m.index).trimEnd();
  if (code.trim() === '') throw new SnippetError(field, 'step marker must follow code on the same line');
  const steps = m.keys.split(',').map((s) => s.trim());
  for (const key of steps) {
    if (!STEP_KEY.test(key)) throw new SnippetError(field, `invalid step key "${key}" (must match ^[a-z0-9-]+$)`);
  }
  return { code, steps: [...new Set(steps)] };
}

const NUMBER_BODY = String.raw`0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(?:\d[\d_]*(?:\.[\d_]*)?|\.\d[\d_]*)(?:[eE][+-]?\d+)?`;
const PY_NUMBER = new RegExp(`^(?:${NUMBER_BODY})[jJ]?(?![A-Za-z0-9_])`);
const JS_NUMBER = new RegExp(`^(?:${NUMBER_BODY})n?(?![A-Za-z0-9_$])`);

function push(tokens: Token[], t: TokenClass, v: string): void {
  if (v === '') return;
  const last = tokens[tokens.length - 1];
  // Merge runs of the same class only where it cannot hide meaning: whitespace, comments, strings.
  if (last && last.t === t && (t === 'ws' || t === 'com' || t === 'str')) last.v += v;
  else tokens.push({ t, v });
}

/** Reads a quoted string starting at `start` (at the opening quote). Returns the end index (exclusive). */
function readQuoted(line: string, start: number, quote: string): { end: number; closed: boolean } {
  let i = start + quote.length;
  while (i < line.length) {
    if (line[i] === '\\') {
      i += 2;
      continue;
    }
    if (line.startsWith(quote, i)) return { end: i + quote.length, closed: true };
    i++;
  }
  return { end: line.length, closed: false };
}

/** Tokenizes one line of code (marker already removed), carrying multi-line state. */
export function tokenizeLine(
  language: Language,
  line: string,
  state: LexState = { kind: 'code' },
): {
  tokens: Token[];
  state: LexState;
} {
  const tokens: Token[] = [];
  const kw = KEYWORDS[language];
  const isPy = language === 'python';
  let i = 0;

  if (state.kind === 'block-comment') {
    const end = line.indexOf('*/');
    if (end === -1) {
      push(tokens, 'com', line);
      return { tokens, state };
    }
    push(tokens, 'com', line.slice(0, end + 2));
    i = end + 2;
    state = { kind: 'code' };
  } else if (state.kind === 'template') {
    const r = readQuoted(line, -1, '`');
    push(tokens, 'str', line.slice(0, r.end));
    if (!r.closed) return { tokens, state };
    i = r.end;
    state = { kind: 'code' };
  } else if (state.kind === 'triple') {
    const r = readQuoted(line, -state.quote.length, state.quote);
    push(tokens, 'str', line.slice(0, r.end));
    if (!r.closed) return { tokens, state };
    i = r.end;
    state = { kind: 'code' };
  }

  while (i < line.length) {
    const rest = line.slice(i);
    const c = line[i]!;

    const ws = /^[ \t]+/.exec(rest);
    if (ws) {
      push(tokens, 'ws', ws[0]);
      i += ws[0].length;
      continue;
    }

    // Comments.
    if (isPy && c === '#') {
      push(tokens, 'com', rest);
      break;
    }
    if (!isPy && rest.startsWith('//')) {
      push(tokens, 'com', rest);
      break;
    }
    if (!isPy && rest.startsWith('/*')) {
      const end = line.indexOf('*/', i + 2);
      if (end === -1) {
        push(tokens, 'com', rest);
        return { tokens, state: { kind: 'block-comment' } };
      }
      push(tokens, 'com', line.slice(i, end + 2));
      i = end + 2;
      continue;
    }

    // Strings (Python prefixes r, b, f, u and pairs like rb / fr).
    const pyPrefix = isPy ? /^([rRbBfFuU]{1,2})?("""|'''|"|')/.exec(rest) : null;
    if (pyPrefix) {
      const prefix = pyPrefix[1] ?? '';
      const quote = pyPrefix[2]!;
      const r = readQuoted(line, i + prefix.length, quote);
      push(tokens, 'str', line.slice(i, r.end));
      i = r.end;
      if (!r.closed && quote.length === 3) return { tokens, state: { kind: 'triple', quote } };
      continue;
    }
    if (!isPy && (c === '"' || c === "'" || c === '`')) {
      const r = readQuoted(line, i, c);
      push(tokens, 'str', line.slice(i, r.end));
      i = r.end;
      // Only template literals may span lines.
      if (!r.closed && c === '`') return { tokens, state: { kind: 'template' } };
      continue;
    }

    // Numbers: 0x/0b/0o, 12, 1.5, 1., .5, 1e9, 1.e-3; JS BigInt suffix n; Python imaginary suffix j.
    const num = (isPy ? PY_NUMBER : JS_NUMBER).exec(rest);
    if (num && !(i > 0 && /[A-Za-z0-9_$]/.test(line[i - 1]!))) {
      push(tokens, 'num', num[0]);
      i += num[0].length;
      continue;
    }

    // Identifiers and keywords.
    const ident = (isPy ? /^[A-Za-z_][A-Za-z0-9_]*/ : /^[A-Za-z_$][A-Za-z0-9_$]*/).exec(rest);
    if (ident) {
      push(tokens, kw.has(ident[0]) ? 'kw' : 'id', ident[0]);
      i += ident[0].length;
      continue;
    }

    const op = OPERATORS.find((o) => rest.startsWith(o));
    const v = op ?? String.fromCodePoint(line.codePointAt(i)!);
    push(tokens, 'punct', v);
    i += v.length;
  }
  return { tokens, state };
}

/** Parses a whole source file into the API snippet shape plus the ordered set of step keys it uses. */
export function parseSnippet(
  language: Language,
  source: string,
): { snippet: Snippet; stepKeys: string[]; regionStepKeys: string[] } {
  const rawLines = source.replace(/\r\n?/g, '\n').split('\n');
  while (rawLines.length > 0 && rawLines[rawLines.length - 1]!.trim() === '') rawLines.pop();

  const main: CodeLine[] = [];
  const blocks: Record<'helpers' | 'definitions', CodeLine[] | null> = { helpers: null, definitions: null };
  let region: 'helpers' | 'definitions' | null = null;
  let regionStart = 0;
  let state: LexState = { kind: 'code' };
  const stepKeys: string[] = [];
  const regionStepKeys: string[] = [];

  rawLines.forEach((raw, n) => {
    const field = `line ${n + 1}`;
    const open = REGION[language].open.exec(raw);
    if (open) {
      const name = open[1];
      if (name !== 'helpers' && name !== 'definitions') {
        throw new SnippetError(field, `unknown region "${name}" (use helpers or definitions)`);
      }
      if (region) throw new SnippetError(field, `region "${name}" opened inside region "${region}"`);
      if (blocks[name]) throw new SnippetError(field, `region "${name}" appears twice`);
      region = name;
      regionStart = n + 1;
      blocks[name] = [];
      return;
    }
    if (REGION[language].close.test(raw)) {
      if (!region) throw new SnippetError(field, 'endregion without a matching region');
      region = null;
      return;
    }
    const { code, steps } = splitMarker(language, raw, field, state);
    const lexed = tokenizeLine(language, code, state);
    state = lexed.state;
    const bucket = region ? regionStepKeys : stepKeys;
    for (const s of steps) if (!bucket.includes(s)) bucket.push(s);
    (region ? blocks[region]! : main).push({ tokens: lexed.tokens, steps });
  });

  if (region) throw new SnippetError(`line ${regionStart}`, `region "${region}" is never closed`);
  if (main.length === 0) throw new SnippetError('line 1', 'file has no code outside regions');

  return {
    snippet: {
      lines: main,
      helpers: blocks.helpers ? { lines: blocks.helpers } : null,
      definitions: blocks.definitions ? { lines: blocks.definitions } : null,
    },
    stepKeys,
    regionStepKeys,
  };
}

/** The source text of a snippet line (tokens joined); used by tests and "Copy code" parity checks. */
export function lineText(line: CodeLine): string {
  return line.tokens.map((t) => t.v).join('');
}
