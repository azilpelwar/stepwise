/**
 * Deep links (FR-49, EC-2, EC-18): `/p/:slug?view=<problem|solution>&approach=<key>&lang=<language>&ex=<1|2|3>
 * &frame=<n>` or `&in=<base64url JSON>` instead of `ex`. Every malformed value falls back; parsing never throws.
 */
import type { Json, Language, ProblemInput } from '@/viz/engine/types';
import { LANGUAGES } from '@/viz/engine/types';

export const SHARED_INPUT_NOTICE = 'The shared input could not be loaded.';

export type Selection = { kind: 'example'; idx: number } | { kind: 'custom'; input: ProblemInput };

export type DeepLinkState = {
  stage: 1 | 2;
  /** view=solution: the slug must be added to `stepwise.revealed`. */
  markRevealed: boolean;
  approach: string;
  lang: Language;
  selection: Selection;
  /** Raw frame request; clamped against the frame count later (`clampFrame`). null when absent. */
  frame: string | null;
  /** Shown when `in` was present but unusable. */
  notice: string | null;
};

export type DeepLinkContext = {
  approaches: ReadonlyArray<{ key: string; isDefault: boolean }>;
  /** Slug is in `stepwise.revealed`. */
  revealed: boolean;
  /** `stepwise.lang` (may be anything). */
  storedLang: string | null;
  exampleCount: number;
  /** The problem's `io.inputs` names: a decoded `in` is rebuilt from these keys only (extra keys are dropped). */
  inputNames: readonly string[];
  /** Accepts a decoded custom input (shape and §9 limits); false → Example 1 + notice. */
  acceptInput: (input: ProblemInput) => boolean;
};

export function isLanguage(v: unknown): v is Language {
  return typeof v === 'string' && (LANGUAGES as readonly string[]).includes(v);
}

/** Stored language, else Python (FR-36). */
export function defaultLanguage(stored: string | null): Language {
  return isLanguage(stored) ? stored : 'python';
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function encodeInput(input: ProblemInput): string {
  return toBase64Url(new TextEncoder().encode(JSON.stringify(input)));
}

/** A fresh input holding only `names` (own properties of `raw`); anything else in the link is dropped. */
export function pickInput(raw: ProblemInput, names: readonly string[]): ProblemInput {
  const out: Record<string, Json> = {};
  for (const n of names) if (Object.hasOwn(raw, n)) out[n] = raw[n] as Json;
  return out;
}

/** base64url JSON object → input, or null when anything is off (bad base64, bad UTF-8, not a JSON object). */
export function decodeInput(raw: string): ProblemInput | null {
  if (!/^[A-Za-z0-9_-]{1,4000}$/.test(raw)) return null;
  try {
    const b64 = raw.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const parsed: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
    return parsed as Record<string, Json>;
  } catch {
    return null;
  }
}

export function parseDeepLink(params: URLSearchParams, ctx: DeepLinkContext): DeepLinkState {
  const view = params.get('view');
  const stage: 1 | 2 = view === 'solution' ? 2 : view === 'problem' ? 1 : ctx.revealed ? 2 : 1;
  const defaultApproach = ctx.approaches.find((a) => a.isDefault)?.key ?? ctx.approaches[0]?.key ?? '';
  const askedApproach = params.get('approach');
  const approach = ctx.approaches.some((a) => a.key === askedApproach) ? (askedApproach as string) : defaultApproach;
  const askedLang = params.get('lang');
  const lang = isLanguage(askedLang) ? askedLang : defaultLanguage(ctx.storedLang);

  let selection: Selection = { kind: 'example', idx: 0 };
  let notice: string | null = null;
  const rawIn = params.get('in');
  if (rawIn !== null) {
    const decoded = decodeInput(rawIn);
    const input = decoded ? pickInput(decoded, ctx.inputNames) : null;
    if (input && ctx.acceptInput(input)) selection = { kind: 'custom', input };
    else notice = SHARED_INPUT_NOTICE;
  } else {
    const ex = params.get('ex');
    const n = ex !== null && /^\d+$/.test(ex) ? Number(ex) : NaN;
    if (Number.isInteger(n) && n >= 1 && n <= ctx.exampleCount) selection = { kind: 'example', idx: n - 1 };
  }

  return { stage, markRevealed: view === 'solution', approach, lang, selection, frame: params.get('frame'), notice };
}

/** The params `replaceState` writes on stage/approach/language/example changes (no frame: FR-49). */
export function linkParams(s: {
  stage: 1 | 2;
  approach: string;
  lang: Language;
  selection: Selection;
}): URLSearchParams {
  const p = new URLSearchParams();
  p.set('view', s.stage === 2 ? 'solution' : 'problem');
  p.set('approach', s.approach);
  p.set('lang', s.lang);
  if (s.selection.kind === 'custom') p.set('in', encodeInput(s.selection.input));
  else p.set('ex', String(s.selection.idx + 1));
  return p;
}

/** "Copy link" URL: the same params plus the current frame (Flow C). */
export function shareUrl(
  origin: string,
  slug: string,
  s: { stage: 1 | 2; approach: string; lang: Language; selection: Selection; frame: number },
): string {
  const p = linkParams(s);
  p.set('frame', String(s.frame));
  return `${origin}/p/${encodeURIComponent(slug)}?${p.toString()}`;
}
