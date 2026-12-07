# Stepwise — Product Specification

Version 2.0 · replaces v1.0. §0 lists what changed.

Requirement ids: `FR-n` (functional), `VS-n` (visual system), `EN-n` (engine), `CT-n` (content), `P01`–`P13` (problems), `NFR-n` (non-functional), `EC-n` (edge cases), `AC-n` (acceptance). Every testable line carries one.

## 0. Changes from v1

| Area | v1 | v2 |
|---|---|---|
| Purpose | Public learning tool | Portfolio piece: a public learning tool that also shows how it was built with an agent harness. No revenue goal |
| Scope | 17 problems in Phase 1, all 75 in Phase 2 | **13 problems, built deep.** No "Coming soon" rows. More problems are future work (§15) |
| Languages | Python, Java, C++, JavaScript, TypeScript | **Python, JavaScript, TypeScript** |
| Solution animation | One visual per problem | **Every approach has its own signature animation** (§6.4). Two approaches of one problem never share the same motion story |
| Examples | 3 abstract examples | **Every example has a real-world scenario** (§8.3): a title, a one-sentence story, a name for each input element where it fits, and what `input`/`target`/`answer` mean in the story |
| Motion vocabulary | 9 motions | Adds `fly`, `link`, `fold`, `fill` (§6.3) |
| Visual reference | None | `docs/design/prototype-two-sum.html` is the approved look and feel (§10) |
| Cell size | 44px | 52px desktop, 38px mobile |
| Reveal | "Lead panel stays in place" | The visualization card glides from the right column (Stage 1) to the left column (Stage 2) |
| Code editor / practice mode | Future | Still out of scope. Specified as Phase B (§15) so the engine leaves room for it |

## 1. Product summary

Stepwise is a free, no-login web app that teaches 13 classic coding-interview problems through step-by-step animated visualizations. Every problem is taught in two stages:

1. **Understand the problem.** A paraphrased summary, the input/output definition, three example cards, each tied to a real-world scenario, and a short animated explainer that shows what the problem asks: the input, the goal, the answer on an example, and the rule that is easy to miss. The solution stays hidden.
2. **Solution, behind a Reveal solution button.** For each approach: a signature animation of the algorithm on a small input, the solution code beside it in **Python, JavaScript and TypeScript** with the line(s) for the current step highlighted, a one-sentence narration per step, the live variable values, and a key insight.

Stepwise is not affiliated with LeetCode. Problem descriptions, examples and scenarios are original. Each problem links to its page on leetcode.com.

### 1.1 Goals

1. A learner understands what a problem asks, and where it shows up in real life, within 30 seconds, without seeing any solution.
2. After revealing the solution, a learner understands the optimal approach in under 3 minutes by pressing Play.
3. Comparing two approaches of the same problem makes the difference in cost visible, not just stated.
4. The highlighted code line always matches the animated step, in all three languages.
5. Learners can change the input (within limits) and watch the algorithm run on it.
6. It looks and moves like the approved prototype (§10) on every problem.
7. Every screen works at 375px wide, in light and dark themes, by keyboard alone, and with a screen reader.
8. The repository shows how the product was built: spec, plan, decisions and harness run reports are committed and linked from the About page (§14).

### 1.2 Non-goals

- No accounts, no server-side user data, no comments, no analytics or tracking, no ads, no payments.
- No code editor or execution of user-written code in this build (see Phase B, §15).
- No Java or C++ code.
- No problem statements, examples or images copied from LeetCode; no LeetCode logo; no "LeetCode" in the product name.
- No AI features.

### 1.3 Phases

| Phase | Scope |
|---|---|
| **A (this build)** | Catalogue, problem screen, About, the visualization engine and player, the primitives in §6.2, and the 13 problems in §9 |
| **B (future, not built now)** | Practice sandbox (§15) |

## 2. Users and main flows

**Primary user:** a software engineer preparing for interviews who reads Python or JavaScript/TypeScript and wants to understand *why* a solution works.
**Secondary user:** a hiring manager or interviewer looking at Ankur's portfolio, who opens one problem and the About page.

- **Flow A, learn a problem:** Catalogue → problem → Stage 1 opens and the explainer plays once → read the scenario and problem card, click other examples → (optional) Show a hint → **Reveal solution** → Stage 2: read the insight → Play → pause at the key moment, step back and forth → switch approach and compare → switch language → the problem is marked viewed when the default approach reaches its last frame.
- **Flow B, try my own input:** Stage 2 → Input panel → Custom → edit → Run → the animation restarts on the new input. Invalid input shows field-level errors and does not run. Custom inputs have no scenario.
- **Flow C, share a moment:** Copy link → the URL encodes problem, stage, approach, language, example (or custom input) and frame → the recipient opens the same frame.
- **Flow D, see how it was built:** About → "How Stepwise was built" → links to the spec, plan, decisions and harness reports in the repository.

## 3. Screens

| Screen | Route | Opens with | Primary action |
|---|---|---|---|
| Catalogue | `/` | Problem list grouped by pattern | "Continue" (last opened problem) or "Start with Two Sum" |
| Problem | `/p/:slug` | Stage 1, explainer at frame 0 | Stage 1: Reveal solution. Stage 2: Play / Pause |
| About | `/about` | What Stepwise is | None (links only) |
| Not found | unknown route or slug | "Problem not found" | "Back to all problems" |

**FR-1** App shell: brand mark + "Stepwise" on the left; nav "Problems" (`/`) and "About" (`/about`); theme toggle on the right. Below `md` the nav moves to a fixed bottom bar.
**FR-2** Footer on every screen: "Not affiliated with LeetCode. Problem summaries, examples and scenarios are original. Solutions are MIT licensed."

### 3.1 Catalogue (`/`)

- **FR-3** Header: title "Problems", description "13 interview problems, explained step by step.", progress readout "N of 13 viewed".
- **FR-4** Filters in one row (wraps on mobile): search (title or LeetCode number, case-insensitive, trimmed, 0–60 chars); difficulty chips All/Easy/Medium/Hard; pattern select (All + patterns in §8.1 that have problems); status chips All/Not viewed/Viewed/Bookmarked. Filters combine with AND and are mirrored in the URL query (`?q=&difficulty=&pattern=&status=`); unknown values are ignored.
- **FR-5** One section per pattern (name, count). Each row: LeetCode number, title, difficulty (status dot + text), approach count, the title of Example 1's scenario in muted text (e.g. "Spend a gift card exactly"), viewed indicator, bookmark toggle. Rows link to `/p/:slug`.
- **FR-6** States: loading = skeleton rows; empty = "No problems match these filters" + "Clear filters"; error = the API message + "Try again".

### 3.2 Problem screen (`/p/:slug`)

**FR-7** Header band: LeetCode number + title (h1), difficulty, pattern chip, approach selector (Stage 2 only, segmented control, shown when 2+ approaches), bookmark toggle, "Copy link", "Open on LeetCode" (new tab, `rel="noopener noreferrer"`). Below the title, the stage indicator "1 · Understand the problem → 2 · Solution"; step 2 shows a lock icon and "Hidden" until revealed, and both steps are clickable after reveal.

#### Stage 1 — Understand the problem

Desktop (≥ 900px): two columns, problem card ≈ 40% left, explainer card ≈ 60% right; the locked solution card spans the full width below. Below 900px: one column in the order problem card, explainer, solution card. Below 640px the solution card's two buttons stick to the bottom of the viewport as a compact bar.

**Problem card**
- **FR-8** Summary (≤ 600 characters).
- **FR-9** Input / Output definition: one row per parameter (name in monospace, type chip, one-line description) and one output row. Hovering or focusing a row highlights the matching element in the explainer (the panel, or the target badge).
- **FR-10** Constraints: collapsible; expanded on desktop, collapsed on mobile.
- **FR-11** Three example cards. Each shows: label ("Example 1", "Example 2", "Edge: <edge>"), a mini preview (the lead panel drawn statically at small scale, answer elements in `found`), the input and output in monospace, and the scenario line (scenario icon + scenario title). Clicking a card loads that example into the explainer and plays it. The active card has an accent border.

**Explainer card**
- **FR-12** Scenario strip at the top of the visualization area: icon in an icon well, label "Real world", scenario title, the one-sentence story, and mapping chips (`nums = item prices`, `target = gift card value`, `answer = the two items to buy`).
- **FR-13** The lead panel shows each input element's scenario name under its index (e.g. "Notebook" under index 1) when the scenario defines names.
- **FR-14** A 6–20 frame animation on the selected example in chapters Input → Goal → Answer → Watch out (Watch out only when the problem has a `watchOut`). Chapter markers with labels sit on the scrubber. Narration uses the scenario's words ("Buy the Notebook and the Socks: return [1, 3].").
- **FR-15** The explainer shows **what**, never **how**: only panels that represent inputs and output, plus a target/goal badge and an output card. No helper structures from any solution; narration never names a technique.
- **FR-16** Autoplay once per problem per browser after 400 ms; later visits and reduced-motion users start paused at frame 0. No speed menu, no code, no variables, no custom input.

**Locked solution card**
- **FR-17** Skeleton lines shaped like code (no real code in the DOM), lock icon, "Solution hidden", "Try it yourself first, then reveal the solution."
- **FR-18** "Show a hint" (secondary) replaces itself with the hint (≤ 160 chars). "Reveal solution" (primary) runs the reveal transition (§6.3) and opens Stage 2.

#### Stage 2 — Solution

Desktop (≥ 900px): problem bar full width on top; left column ≈ 60%: insight callout, visualization card (scenario strip compact, lead panel, approach-specific panels, narration, player); right column ≈ 40%: code panel, Variables panel, Input panel; complexity card full width below. Below 900px: one column in that order. Below 640px: player bar fixed to the bottom of the viewport above the nav; code panel collapsed to the current lines ± 2 with "Show full code"; Variables and Input collapsible, collapsed by default.

- **FR-19** Problem bar: example label and scenario title, `input → output` in monospace, "Show problem" (expands the full problem card in place), "Hide solution" (ghost; returns to Stage 1, locks the card, removes the slug from `stepwise.revealed`).
- **FR-20** Insight callout: 1–2 sentences (≤ 220 chars) for the selected approach, lightbulb icon in an icon well.
- **FR-21** The visualization card renders the selected approach's panels and signature animation (§6.4, §9). Switching approach swaps the panels; the lead panel keeps its position.
- **FR-22** Complexity card: table of every approach (name, "optimal" chip on the default, time, space, one-line why); the selected approach's row has an accent bar.
- **FR-23** When a problem has 2+ approaches, the final frame of each non-default approach is a comparison key moment with a pair of bars: this approach's count vs the default approach's count on the same input. The label is "Same answer, more work" when comparing time, or the label §9 gives when comparing memory (e.g. "Same answer, less memory").

#### Player bar (both stages)

| Id | Control | Behaviour | Keyboard |
|---|---|---|---|
| FR-24 | Play / Pause | Toggles autoplay; at the last frame it reads "Replay" | Space (not in a text field or on a button) |
| FR-25 | Step back / forward | One frame; disabled at the ends | ← / → |
| FR-26 | Jump to start / end | | Home / End |
| FR-27 | Previous / next key moment | Stage 1: chapters. Stage 2: key moments. Disabled when none | Shift+← / Shift+→ |
| FR-28 | Scrubber | Range over all frames; markers clickable; dragging renders without transitions | Arrows when focused |
| FR-29 | Speed (Stage 2 only) | 0.5×, 1×, 2×, 4×; 1× = 900 ms per frame | — |
| FR-30 | Readout | "Step 12 of 48" | — |

- **FR-31** Autoplay holds each key-moment frame for 2.5× the frame duration.
- **FR-32** Autoplay pauses when the tab is hidden and stays paused.
- **FR-33** Changing input, example or approach resets to frame 0, paused. Changing language keeps frame and play state.
- **FR-34** Speed and language persist (`stepwise.speed`, `stepwise.lang`).
- **FR-35** The last frame of the default approach adds the slug to `stepwise.viewed`.

#### Code panel

- **FR-36** Tabs in fixed order Python, JavaScript, TypeScript; default the stored language, else Python. "Copy code" copies the selected language without step markers.
- **FR-37** Line numbers, JetBrains Mono, ligatures off, monochrome highlighting (keywords weight 500; comments muted; numbers and strings in accent text).
- **FR-38** Current-step lines: accent-soft-strong background, 3px accent bar on the left, line number in accent text. Previous-step lines: canvas background for one frame. Current lines scroll into view inside the panel (never scrolls the page).

#### Variables panel

- **FR-39** Key–value list of `vars` in insertion order, names exactly as in code. A changed value shows accent text, a dot and a visually hidden "(changed)". Values over 60 chars are truncated with the full value in a tooltip.

#### Input panel

- **FR-40** Chips "Example 1", "Example 2", "Edge: …", "Custom". Custom opens the problem's form (§7.5); Run validates; errors show under each field; a run over 2,000 frames shows "This input is too large to animate. Try a smaller one."
- **FR-41** Custom input has no scenario: the scenario strip is hidden and cells show no names.

#### Narration

- **FR-42** One sentence per frame (≤ 140 chars) in a band under the visualization, announced via `aria-live="polite"`. Key-moment frames prefix a small accent chip with the key-moment label.

### 3.3 About (`/about`)

- **FR-43** Sections: what Stepwise is; how a problem works (two stages, scenarios, approaches); player shortcuts table; legend of visual states rendered with the real components; credits and disclaimer; licence.
- **FR-44** "How Stepwise was built": 3–5 sentences on the agent-harness workflow, then links to these files in the public repository: `SPEC.md`, `docs/PLAN.md`, `docs/DECISIONS.md`, `docs/design/prototype-two-sum.html`, and `docs/auto/REPORT.md` when it exists. The repository base URL comes from build-time config `VITE_REPO_URL`; when unset, the section shows the file names without links.

## 4. Functional rules

- **FR-45** Problems are listed in pattern order (§8.1), then `sortOrder`.
- **FR-46** Each problem has 1–3 approaches in fixed order; exactly one is the default (optimal).
- **FR-47** Each approach has code in exactly three languages: `python`, `javascript`, `typescript`.
- **FR-48** Each problem has exactly 3 examples; each example has a scenario (§8.3).
- **FR-49** Deep link: `/p/:slug?view=<problem|solution>&approach=<key>&lang=<language>&ex=<1|2|3>&frame=<n>` or `&in=<base64url JSON>` instead of `ex`.
  - `view=solution` opens Stage 2 and adds the slug to `stepwise.revealed`. Missing/unknown `view`: Stage 2 if the slug is in `stepwise.revealed`, else Stage 1.
  - Unknown `approach` → default. Unknown `lang` → stored language, else Python. `ex` outside 1–3 → 1. `frame` not an integer or < 0 → 0; past the end → last frame. Invalid `in` → Example 1 plus the notice "The shared input could not be loaded."
  - The URL updates with `replaceState` when stage, approach, language or example changes. The frame is written only by "Copy link".
- **FR-50** Bookmarks toggle the slug in `stepwise.bookmarks`.
- **FR-51** Without localStorage the app works fully, without persistence and without an error.
- **FR-52** Theme follows the OS until chosen; the choice persists (`theme`).

## 5. API

Read-only JSON API under `/api`, served by the app container, proxied by web. No auth. `application/json; charset=utf-8`.

| Id | Endpoint | Returns |
|---|---|---|
| FR-53 | `GET /api/patterns` | `[{ slug, name, description, sortOrder, problemCount }]`, only patterns with problems |
| FR-54 | `GET /api/problems` | `[{ slug, lcNumber, title, difficulty, pattern, sortOrder, approachCount, scenarioTitle }]` (`scenarioTitle` = Example 1's) |
| FR-55 | `GET /api/problems/:slug` | Full problem (below) |
| FR-56 | `GET /health` | `200 {"status":"ok"}` once seeding is done |

```jsonc
// GET /api/problems/two-sum (abridged)
{
  "slug": "two-sum", "lcNumber": 1, "title": "Two Sum", "difficulty": "easy",
  "pattern": { "slug": "arrays-hashing", "name": "Arrays & Hashing" },
  "leetcodeUrl": "https://leetcode.com/problems/two-sum/",
  "summary": "…", "hint": "…", "watchOut": "You may not use the same element twice.",
  "io": { "inputs": [{ "name": "nums", "type": "int[]", "description": "…" }, …],
          "output": { "type": "int[]", "description": "…" } },
  "constraints": ["…"],
  "examples": [{
    "idx": 1, "label": "Example 1",
    "input": { "nums": [3, 8, 11, 5], "target": 13 }, "expected": [1, 3],
    "scenario": {
      "icon": "gift", "title": "Spend a gift card exactly",
      "story": "You have a $13 gift card and want two different items that use it up exactly.",
      "names": { "nums": ["Pens", "Notebook", "Mug", "Socks"] },
      "mapping": [["nums", "item prices"], ["target", "gift card value"], ["answer", "the two items to buy"]],
      "narration": { "goal": "…", "answer": "…", "watchOut": "…" }
    }
  }, …],
  "approaches": [{
    "key": "hash-map", "name": "Hash map", "isDefault": true,
    "insight": "…", "time": "O(n)", "space": "O(n)", "timeWhy": "…", "spaceWhy": "…",
    "snippets": {
      "python": { "lines": [{ "tokens": [{ "t": "kw", "v": "for" }, …], "steps": ["loop"] }, …] },
      "javascript": { … }, "typescript": { … }
    }
  }, …]
}
```

- **FR-57** Unknown slug → `404 {"error":"not_found","message":"Problem not found"}`.
- **FR-58** Responses carry `Cache-Control: public, max-age=300` and an `ETag` from the content hash; `If-None-Match` returns `304`.
- **FR-59** Code lines arrive with step markers removed and tokens pre-classified (`kw`, `num`, `str`, `com`, `id`, `punct`, `ws`).

## 6. Visual system

Built only from the project's design system (its design-system rules and `tokens.css`): one accent, accent-soft, slate neutrals, success, danger, border, muted. **VS-1** No other hues; every state also has a shape or text cue.
**VS-2** Fonts: Inter 400/500 for UI; JetBrains Mono 400/500 for code and data values only, tabular numerals, ligatures off. Both self-hosted.

### 6.1 Element states

| State | Meaning | Look | Non-colour cue |
|---|---|---|---|
| `default` | untouched | card fill, 1px strong border | — |
| `active` | processed this step | accent fill, white text | 2px ring |
| `compare` | being read or compared | 2px accent inset outline | outline weight |
| `range` | inside the current window / segment / sorted half | accent-soft band behind elements | bracket ends |
| `done` | processed, no longer relevant | slate 15% fill, muted text | lighter text |
| `found` | part of the answer | success-soft fill, success border | check badge |
| `rejected` | ruled out / invalid | danger dashed outline, danger-soft fill | value struck through |
| `ghost` | best-so-far kept for reference | dashed muted outline | "best" label |
| `new` | just inserted (one frame) | accent-soft fill, accent border | — |

**VS-3** Pointer tags: pill chips with a caret, text = the variable name exactly as in code; primary pointer in accent text, others muted. Two pointers on one element stack.

### 6.2 Primitives (Phase A)

Each is a React component rendering one typed state (§7.2), animating between consecutive states. Each element has a stable id (array: index; map: key; tree/graph: node id; grid: `r,c`; table: `r,c`; interval: index) so effects (§6.3) can address it.

| Id | Primitive | Used by |
|---|---|---|
| VS-10 | **ArrayView**: cells (value, index, optional scenario name below), pointer tags, range bands, arcs between cells with a label | P01, P02, P04, P05, P13 |
| VS-11 | **HashMapView**: rows key → value (+ optional scenario name), dashed "x → not found" row for a miss, `empty` placeholder | P01, P04, P13 |
| VS-12 | **StackView**: vertical, "top" label, push from above, pop up and out | P02, P06, P07 |
| VS-13 | **QueueView**: horizontal, "front"/"back" labels | P07, P08, P09 |
| VS-14 | **LinkedListView**: node boxes, `next` arrows, `null` terminal, pointer tags; arrow re-targeting redraws the curve | P06 |
| VS-15 | **TreeView**: tidy layout, 40px circles, per-node badge, subtree swap animates positions, optional mirror axis | P07, P10 |
| VS-16 | **GraphView**: nodes + directed edges, in-degree badges, layered layout when acyclic else circular, authored coordinates allowed | P09 |
| VS-17 | **GridView**: cells with row/col indices, value, label (island number), ring index (BFS distance) | P08 |
| VS-18 | **DPTableView**: 1-D or 2-D, header labels, dependency arrows into the active cell, backtrack path | P10, P11 |
| VS-19 | **CallStackView**: frames `fn(args)`, top highlighted, return value shown one step before pop | P06, P07, P08, P10 |
| VS-20 | **RecursionTreeView**: call tree, memo hits as small "memo" stubs, call counter | P10 |
| VS-21 | **TimelineView**: number line, interval bars on lanes, sweep line, output lane, event markers +1/−1 | P12 |
| VS-22 | **HeapView**: tree with array form below, linked by index, sift swaps in both | P13 |
| VS-23 | **BucketView**: labelled shelves (frequency 1…n), items drop onto shelves | P13 |
| VS-24 | **SeriesView**: line with points over days, labelled reference line, profit bracket, ghost "best" bracket | P03 |
| VS-25 | **PairGridView**: upper-triangle grid of `(i, j)` pairs, fills with the checked value; "k of n pairs checked" | P01, P03 |
| VS-26 | **StringView**: characters as cells; characters can collapse out (used for "remove pairs") | P02, P04, P11 |

**VS-27** Universal pieces: scenario strip, narration band, Variables panel, operation counter ("comparisons", "lookups", "calls", "cells filled"), result card (`found`, or `rejected` for false/−1/empty), comparison bars.

### 6.3 Motion

Inside the visualization, motion is content. Outside it, interface motion is limited to page fade-in, the reveal transition and dialogs.

| Name | Used for | Animation | 1× duration |
|---|---|---|---|
| `enter` | element appears | fade in + rise 8px | 250 ms |
| `exit` | element leaves | fade out + fall 8px | 200 ms |
| `move` | pointer or element changes place | translate along the structure | 250 ms |
| `swap` | two elements trade places | curved arcs that don't overlap | 350 ms |
| `connect` | arrow/arc/path appears | stroke draws source → target | 300 ms |
| `emphasize` | state becomes active/found/rejected | outline draws, fill fades in | 200 ms |
| `value` | value changes in place | old slides up and fades, new slides in | 200 ms |
| `stagger` | several elements enter | `enter` + 40 ms per element, ≤ 400 ms | — |
| `rise` | output card / result card | rises 16px and settles | 350 ms |
| **`fly`** | a value travels between panels (insert into map, push onto stack, probe a lookup) | a copy chip moves from the source element to the target element; the target appears as it lands | 380–420 ms |
| **`link`** | a found relationship across panels (map row ↔ array cell) | a success-coloured curve draws between the two elements after the `fly` lands, ends in a dot | 700 ms incl. delay |
| **`fold`** | a discarded region (binary search half, popped scope) | the region compresses toward its edge and turns `done` | 300 ms |
| **`fill`** | a table cell or grid cell gets its value | value scales in from 60% with the dependency arrows drawn first | 250 ms |

- **VS-30** Easing `cubic-bezier(0.2, 0, 0, 1)` everywhere; no bounce, overshoot, pulse or loop.
- **VS-31** Durations scale with speed (2× halves, 4× quarters, 0.5× × 1.6).
- **VS-32** Stepping back renders the previous state with plain state transitions; `fly` and `link` play only when stepping forward by exactly one frame or during autoplay.
- **VS-33** Scrubbing and jumps render without transitions. A new step cancels running transitions and removes in-flight `fly` chips first.
- **VS-34** Animate transform and opacity (plus colour on state changes); 60 fps.
- **VS-35** Reveal transition (≤ 500 ms): the locked card fades (150 ms) while the problem card collapses into the problem bar (250 ms); then the layout switches and the visualization card glides from its old position to its new one (250 ms, FLIP); the code, Variables and Input panels slide in from the right (desktop) or below (narrow), and insight/problem bar/complexity fade in (250 ms, starting at 200 ms). Focus moves to the Solution heading; a live region says "Solution revealed". Hide solution reverses it.
- **VS-36** `prefers-reduced-motion: reduce`: every transition is instant, including reveal, `fly` and `link`; autoplay still works when pressed; the explainer does not autoplay.

### 6.4 Signature animations (one per approach)

**VS-40** Every approach has a **signature**: the one visual idea that shows why it works and what it costs. §9 defines it per approach.
**VS-41** Two approaches of the same problem must differ in at least two of: panel set, motion vocabulary used, and what the counter measures. Re-skinning one animation (same panels, same motions) does not count.
**VS-42** The optimal approach's signature must make its key insight visible on screen at the key moment (e.g. Two Sum: the lookup `fly` lands on the partner row and a `link` draws back to the partner cell).
**VS-43** Non-optimal approaches must make their cost visible as it grows (a grid of pairs filling up, a recursion tree widening, a counter climbing), and end on the comparison bars (FR-23).

### 6.5 Polish and sizing

- **VS-50** Visualization area: card, 32px padding desktop / 16px mobile; panel titles small uppercase muted (code-like names inside titles keep their case); hairlines between panels.
- **VS-51** Array/grid/string cells 52px desktop, 38px mobile; tree/graph nodes 40px; values 17px mono (15px mobile).
- **VS-52** Arrows and connectors 1.5px with round caps; DP dependency arrows curve around numbers.
- **VS-53** Empty structures render their outline with "empty", never blank space.
- **VS-54** Both themes designed together; every state meets contrast in both.
- **VS-55** At 1024px, the maximum custom input of every problem fits without horizontal scroll. Under 640px, ArrayView, StringView, GridView, PairGridView and DPTableView may scroll inside their panel and keep the active element in view.

## 7. Visualization engine

### 7.1 Frames

```ts
type ElementRef = { panel: string; id: string };

type Effect =
  | { kind: "fly"; from: ElementRef; to: ElementRef; label: string }
  | { kind: "link"; from: ElementRef; to: ElementRef; state: "found" | "compare" | "rejected" }
  | { kind: "fold"; panel: string; from: string; to: string };

type Frame = {
  step: string;                        // drives the code highlight
  narration: string;                   // ≤ 140 chars
  panels: Record<string, PanelState>;  // full state of every panel, not a diff
  vars: Array<[name: string, value: Json]>;
  counter: { label: string; value: number };
  effects?: Effect[];                  // played when entering this frame forward
  keyMoment?: { label: string };       // ≤ 30 chars
  compare?: { mine: number; optimal: number; mineLabel: string; optimalLabel: string };
  result?: Json;                       // final frame only
};

type ExplainerFrame = {
  chapter: "input" | "goal" | "answer" | "watch-out";
  narration: string;
  panels: Record<string, PanelState>;  // input/output panels only
  badge?: { label: string; value: Json; emphasized?: boolean };
  arcs?: Array<{ from: string; to: string; label: string; state: "found" | "rejected" }>;
  output?: Json;
};
```

- **EN-1** A trace starts with step `init` and ends with step `return` carrying `result`.
- **EN-2** Every frame has the full state of every panel the approach declares.
- **EN-3** `result` on the final frame equals `examples[i].expected` (order-insensitive where the problem allows).
- **EN-4** Every example yields at least one key moment for every approach.
- **EN-5** ≤ 2,000 frames per trace.
- **EN-6** Tracers and explainers are pure and deterministic.
- **EN-7** Every `ElementRef` in `effects` points at an element that exists in that frame (or, for `fly` to a new element, in that frame's target panel).
- **EN-8** Explainer: chapters in order; `input`, `goal`, `answer` required; `watch-out` required when `watchOut` exists; 6–20 frames; final `answer` frame's `output` equals `expected`; only input/output panel kinds; narration for `goal`, `answer` (last frame) and `watch-out` comes from the example's scenario `narration` when present.
- **EN-9** The solution's lead panel uses the explainer's lead panel id (e.g. `nums`) so the reveal carries it over.
- **EN-10** Trace narration may use scenario names when the example has them, and must read correctly without them (custom input).

### 7.2 Panel state types

Each primitive has a typed, schema-validated state. Example:

```ts
type ArrayViewState = {
  kind: "array";
  cells: Array<{ value: string | number; state: VisualState; name?: string }>;
  pointers: Array<{ name: string; index: number; primary?: boolean }>;
  ranges: Array<{ from: number; to: number; label?: string; state: "range" | "ghost" | "found" }>;
  arcs: Array<{ from: number; to: number; label: string; state: "compare" | "found" | "rejected" }>;
};
```

**EN-11** Pointer indices within `[-1, cells.length]`; −1 and `length` render as "before start" / "past end".

### 7.3 Step markers in code

- Python: `need = target - num  #@ compute-need`
- JavaScript / TypeScript: `const need = target - num;  //@ compute-need`
- Several keys: `#@ loop, lookup`. A key may tag several lines.

**EN-12** The API strips the marker and trailing whitespace before tokenizing and records keys in the line's `steps`.
**EN-13** Every key a tracer emits (on the examples and 200 seeded random valid inputs) exists in all three languages for that approach.
**EN-14** Every key in code is emitted on at least one example. `init` and `return` exist in every language.
**EN-15** Variable names in pointer tags and Variables exist with identical spelling in all three code files.

### 7.4 Code style

- **EN-16** LeetCode-style signatures: Python `class Solution` with type hints; JavaScript `var fnName = function(...)`; TypeScript `function fnName(...): ReturnType`, no `any`, passes `tsc --strict`.
- **EN-17** Same algorithm, variable names and structure in all three, so highlighted lines correspond. JavaScript and TypeScript differ only in type annotations.
- **EN-18** Idiomatic otherwise (Python `dict`/`deque`/`heapq`; JS/TS `Map`/`Set`/arrays; a tiny shared `MinHeap` class shown in a collapsed "Helpers" block for JS/TS heap code).
- **EN-19** ≤ 40 lines per approach per language where possible; at most one short comment per 10 lines.
- **EN-20** ListNode/TreeNode use LeetCode's definitions, shown in a collapsed "Definitions" block.

### 7.5 Custom input types

| Type | Editor |
|---|---|
| `int` | number field with min/max |
| `int[]` | comma-separated field with parsed preview |
| `string` | text field with allowed characters |
| `int[][]` (intervals, edges) | rows of two number fields, add/remove row |
| `grid` | clickable cell grid (land/water toggle) with row/col steppers |
| `tree` | level-order field `[5,3,8,null,4]` with live preview |
| `list` | comma-separated values, preview as nodes |

**EN-21** Inputs that break a problem guarantee are rejected with the specific message in §9.

### 7.6 Correctness checks

- **EN-22** Tracer vs reference: an independent TypeScript reference per problem is run on the examples and 200 seeded random valid inputs; the tracer's `result` must match.
- **EN-23** Snippets vs tests: each problem's `tests.json` (the 3 examples + ≥ 5 original edge cases) is run against every approach in all three languages inside a `verifier` Docker image (Python 3.12; Node 22 for JavaScript; TypeScript 5 compiled with `tsc --strict`, run on Node 22).
- **EN-24** Explainer checks per example: EN-8.
- **EN-25** Frame invariants: schema-valid panels, pointers in bounds, narration ≤ 140, starts `init`, ends `return`, ≥ 1 key moment, every effect ref valid (EN-7).
- **EN-26** Signature check: for problems with 2+ approaches, a test asserts VS-41 from the declared panel kinds, effect kinds and counter labels.
- **EN-27** Visual regression on Example 1, light and dark: explainer last frame; for each approach, solution frame 0, first key moment and last frame.

## 8. Content model

### 8.1 Patterns

| sortOrder | slug | name | problems |
|---|---|---|---|
| 1 | `arrays-hashing` | Arrays & Hashing | P01, P13 |
| 2 | `two-pointers-window` | Two Pointers & Sliding Window | P03, P04 |
| 3 | `binary-search` | Binary Search | P05 |
| 4 | `stack-linked-list` | Stacks & Linked Lists | P02, P06 |
| 5 | `trees` | Trees | P07 |
| 6 | `graphs` | Graphs | P08, P09 |
| 7 | `intervals` | Intervals | P12 |
| 8 | `dynamic-programming` | Dynamic Programming | P10, P11 |

### 8.2 Data model

- **patterns**: slug PK, name, description, sort_order unique.
- **problems**: id, slug unique, lc_number unique, title, difficulty (`easy|medium|hard`), pattern_slug FK, sort_order, summary (≤ 600), hint (≤ 160), io jsonb, watch_out (≤ 140, nullable), constraints text[], leetcode_url, content_hash, updated_at.
- **approaches**: id, problem_id FK, key (unique per problem, `^[a-z0-9-]+$`), name, is_default (exactly one per problem), insight (≤ 220), time, space, time_why, space_why, sort_order.
- **snippets**: id, approach_id FK, language (`python|javascript|typescript`, unique per approach), lines jsonb, step_keys text[], source_hash.
- **examples**: id, problem_id FK, idx 1–3 unique per problem, label, input jsonb, expected jsonb, scenario jsonb.

### 8.3 Scenarios

```ts
type Scenario = {
  icon: string;                  // one name from the Icon registry
  title: string;                 // ≤ 40 chars, sentence case, e.g. "Spend a gift card exactly"
  story: string;                 // ≤ 140 chars, one sentence
  names?: Record<string, string[] | Record<string, string>>; // per input: per-element names, ≤ 12 chars each
  mapping: Array<[string, string]>; // 2–4 rows: input or "answer" → meaning in the story
  narration: { goal: string; answer: string; watchOut?: string }; // ≤ 140 chars each
};
```

- **CT-1** Every example has a scenario. The three scenarios of a problem come from three different domains (e.g. shopping, banking, scheduling).
- **CT-2** The scenario must be one where this exact problem, with these exact inputs, is a reasonable way to model the situation. The answer in the story must match `expected`.
- **CT-3** Edge-case examples use their scenario to explain the edge (e.g. "Ana's 4 hours + Ana's 4 hours = 8, but one person can't take both slots").
- **CT-4** Names are original, plain, ≤ 12 characters, and contain no brands or real people.

### 8.4 Content files (source of truth)

```
content/
  patterns.json
  problems/<slug>/
    meta.json      # lcNumber, title, difficulty, pattern, sortOrder, hint, io, watchOut, constraints,
                   # approaches[{key,name,isDefault,insight,time,space,timeWhy,spaceWhy}],
                   # examples[{label,input,expected,scenario}]
    summary.md     # ≤ 600 chars
    tests.json     # ≥ 8 cases
    <approach>.py  <approach>.js  <approach>.ts
web/src/viz/problems/<slug>/
    explainer.ts
    <approach>.trace.ts
    reference.ts
docs/design/prototype-two-sum.html   # approved visual reference (§10)
```

- **CT-5** Seeding at startup: validate, upsert in one transaction, re-seed only when the content hash changes, delete removed problems; invalid content fails startup naming file and field; `/health` is 200 only after seeding.
- **CT-6** Summaries, examples, scenarios and tests are original; never LeetCode's text or example values.
- **CT-7** Hints point at the idea without naming the algorithm or data structure.
- **CT-8** Titles and numbers match leetcode.com; `leetcodeUrl` = `https://leetcode.com/problems/<lc-slug>/`.

## 9. Problems (13)

Per problem: explainer · hint · watch-out · approaches with signature · steps · key moments · examples with scenarios · custom limits. Panel ids in `code font`. Every approach also has the universal pieces (VS-27).

### P01 · Two Sum (#1) · Easy · Arrays & Hashing

The approved prototype implements this problem; it is the reference for behaviour and look (§10).

- **Explainer:** Input: `nums` cells stagger in with scenario names; then the `target` badge. Goal: cells turn `compare`, badge emphasized, goal line "? + ? = 13". Answer: the pair turns `found`, an arc labelled "8 + 5 = 13" draws; then the output card rises ("index 1 → 8 · Notebook"). Watch out: a self-loop arc on one cell, `rejected`, "same position".
- **Hint:** "For each number, what single value would complete the target? How quickly can you tell whether you've already seen it?"
- **Watch out:** "You may not use the same element twice."
- **Approach `brute-force`, signature "every pair, visibly":** panels `nums` (ArrayView), `pairs` (PairGridView). Pointers `i`, `j`; an arc between i and j labelled "3 + 5 = 8 ≠ 13" (`compare`) or "8 + 5 = 13" (`found`); the pair grid fills one cell per check. Counter: "pair sums checked". Steps: `init`, `loop-i`, `check`, `return`. Key moments: "Found the pair"; final "Same answer, more work" with comparison bars.
- **Approach `hash-map` (default), signature "remember, then look up in one jump":** panels `nums`, `seen` (HashMapView, names shown), need row (equation "need = 13 − 5 =" with a probe chip). On `lookup`, the probe `fly`s from the need row to the matching row or a dashed "8 → not found" row. On `insert`, "5→3" `fly`s from the cell into a new row. On the hit, the row turns `found` and a `link` draws from the row to the partner cell. Counter: "lookups in seen". Steps: `init`, `loop`, `compute-need`, `lookup`, `insert`, `return`. Key moment: "Found the pair".
- **Examples:**
  1. `nums=[3,8,11,5], target=13 → [1,3]` · *Spend a gift card exactly*: "You have a $13 gift card and want two different items that use it up exactly." Names Pens, Notebook, Mug, Socks.
  2. `nums=[-3,6,1,9], target=7 → [1,2]` · *Explain a balance change*: "Your balance went up by $7, caused by exactly two of these transactions. Which two?" Names Fee, Deposit, Interest, Transfer.
  3. Edge: duplicate values · `nums=[4,4], target=8 → [0,1]` · *Cover an 8-hour shift*: "Two volunteers each offered 4 hours. Can two people cover the whole 8-hour shift?" Names Ana, Ben. Watch out: "Ana's 4 hours + Ana's 4 hours = 8, but one person can't take both slots."
- **Limits:** length 2–12, values −99…99, target −198…198, exactly one valid pair ("Input must have exactly one pair that adds up to the target").

### P02 · Valid Parentheses (#20) · Easy · Stacks & Linked Lists

- **Explainer:** Input: characters enter. Goal: "Every opener must be closed by the same kind, in the reverse order it was opened." Matching pairs get arcs (nested arcs nest visibly). Answer: all arcs `found` → output `true`, or the first broken arc `rejected` → `false`. Watch out: `([)]`, crossing arcs `rejected`.
- **Hint:** "When you meet a closing bracket, which opening bracket is the only one it's allowed to match?"
- **Watch out:** "Brackets must close in the reverse order they opened. Crossing pairs like ([)] are invalid."
- **Approach `remove-pairs`, signature "collapse until stuck":** panel `s` (StringView). Each pass scans for an adjacent pair `()`, `[]` or `{}`; matching pairs `emphasize` then collapse out (`exit`), the string closes the gap (`move`). Counter: "characters scanned" (climbs per pass, showing the repeated work). Steps: `init`, `scan`, `remove`, `pass-done`, `return`. Key moments: "Stuck: nothing left to remove" (invalid) or "Empty: everything matched"; final "Same answer, more work".
- **Approach `stack` (default), signature "drop in, match the top":** panels `s` (StringView with cursor `i`), `stack` (StackView). Opener: `fly` from the string into the stack top. Closer: `fly` up to the stack top; match → both `found`, the opener pops (`exit`); mismatch or empty stack → both `rejected`. End: leftover stack items `rejected`. Counter: "characters read". Steps: `init`, `loop`, `push`, `check-top`, `pop`, `fail`, `return`. Key moments: "Mismatch" / "Unclosed opener" / "All matched".
- **Examples:**
  1. `s="([]{})" → true` · *Check brackets after formatting*: "A code formatter keeps only the brackets from f(a[0], {k: v}). Do they balance?"
  2. `s="([)]" → false` · *Close the boxes in order*: "Packing boxes: you opened a large box, then a small one inside. You must close the small one first."
  3. Edge: unclosed · `s="((" → false` · *An unfinished line of code*: "Someone opened two function calls and never closed them."
- **Limits:** 0–16 characters from `()[]{}` ("Use only the characters ( ) [ ] { }").

### P03 · Best Time to Buy and Sell Stock (#121) · Easy · Two Pointers & Sliding Window

- **Explainer:** Input: price points enter left to right with day labels and scenario names. Goal: "Buy on one day, sell on a later day. Make the most profit." with a left-to-right time arrow. Answer: buy and sell points `found`, bracket "+7", output `7`. Watch out: an arrow from a later low back to an earlier high `rejected`.
- **Hint:** "If you sell today, which earlier day is the only one worth having bought on?"
- **Watch out:** "You must buy before you sell. If no profit is possible, the answer is 0."
- **Approach `brute-force`, signature "every buy, every sell":** panels `prices` (SeriesView), `pairs` (PairGridView of buy day × sell day, cell = profit, negatives shown muted). For each buy day a horizontal guide line at its price; each sell day draws a vertical profit bracket; best kept as `ghost`. Counter: "pairs checked". Steps: `init`, `loop-buy`, `check-sell`, `update-best`, `return`. Key moments: "New best"; final "Same answer, more work".
- **Approach `one-pass` (default), signature "a falling floor":** panel `prices` only. A reference line "min so far" drops (`move`) whenever a new low appears; a bracket from the floor up to today's point shows today's profit; the best bracket is kept as `ghost` "best". Counter: "days read". Steps: `init`, `loop`, `new-min`, `profit`, `update-best`, `return`. Key moments: "New low", "New best profit".
- **Examples:**
  1. `prices=[5,2,9,4,8] → 7` · *Resell a pair of sneakers*: "You track resale prices for five days and may buy once and sell once." Names Mon–Fri.
  2. `prices=[3,6,1,4,7,2] → 6` · *Flip a concert ticket*: "Ticket prices over six days; the cheapest day is not the first one." Names D1–D6.
  3. Edge: only falling · `prices=[9,7,4,1] → 0` · *A graphics card after a new launch*: "Prices only fall. The best move is not to trade." Names W1–W4.
- **Limits:** length 1–12, prices 0…99.

### P04 · Longest Substring Without Repeating Characters (#3) · Medium · Two Pointers & Sliding Window

- **Explainer:** Input: characters enter with scenario names. Goal: "Find the longest stretch of consecutive characters with no repeats." Answer: the stretch gets a `found` range band; output = its length. Watch out: a non-consecutive pick `rejected` ("must be consecutive").
- **Hint:** "When a character repeats, how far must the start of your stretch move so the repeat is gone?"
- **Watch out:** "A substring is consecutive. Skipping characters doesn't count."
- **Approach `window-set`, signature "shrink one step at a time":** panels `s` (StringView with window band, pointers `left`, `right`), `window` (HashMapView used as a set). On a repeat, `left` moves one cell per frame and each removed character `exit`s from the set until the repeat is gone. Best kept as a `ghost` band. Counter: "pointer moves". Steps: `init`, `extend`, `shrink`, `add`, `update-best`, `return`. Key moments: "Repeat found", "New longest"; final "Same answer, more work".
- **Approach `window-jump` (default), signature "jump past the last copy":** panels `s`, `lastSeen` (HashMapView char → index). On a repeat, the lookup `fly`s to the row, and `left` jumps in one `move` to `lastSeen[c] + 1`, with an arc showing the jump. Counter: "pointer moves". Steps: `init`, `extend`, `lookup`, `jump`, `record`, `update-best`, `return`. Key moments: "Jump", "New longest".
- **Examples:**
  1. `s="abbcdeb" → 4` · *Longest playlist without a repeat*: "Each letter is a song. How long can you listen without hearing a song twice in a row?" Names Aria, Blue, Blue, Coda, Dusk, Echo, Blue.
  2. `s="xyzxyw" → 4` · *Unique visitors in a row*: "Each letter is a visitor ID. What's the longest run of visits with no repeat visitor?"
  3. Edge: empty · `s="" → 0` · *An empty listening history*: "Nothing played yet, so the longest run is 0."
- **Limits:** 0–12 characters, lowercase a–z.

### P05 · Search in Rotated Sorted Array (#33) · Medium · Binary Search

- **Explainer:** Input: cells enter; a faint step shape shows two ascending runs with the rotation point marked. Goal: "Find the position of the target, or −1." Answer: target cell `found`, output index. Watch out: "The values are distinct and were sorted, then rotated once."
- **Hint:** "Cut the list in half. Is at least one half still in order? Can you tell if the target could be in it?"
- **Watch out:** "Exactly one rotation point. Return −1 when the target isn't there."
- **Approach `linear-scan`, signature "read every cell":** panel `nums`; pointer `i` walks; each read `compare`, then `done`. Counter: "cells read". Steps: `init`, `loop`, `check`, `return`. Key moments: "Found" or "Not here"; final "Same answer, more work".
- **Approach `binary-search` (default), signature "keep the half that can hold it":** panel `nums` with pointers `lo`, `mid`, `hi`; the sorted half gets a `range` band labelled "sorted"; the discarded half `fold`s and turns `done`. Counter: "cells read". Steps: `init`, `loop`, `mid`, `found`, `left-sorted`, `right-sorted`, `go-left`, `go-right`, `return`. Key moments: "Sorted half found", "Found".
- **Examples:**
  1. `nums=[21,22,23,1,3,5], target=3 → 4` · *Find the 03:00 entry in a night log*: "A night shift's hourly log starts at 21:00 and wraps past midnight."
  2. `nums=[40,50,60,70,10,20,30], target=60 → 2` · *Find a seat in a rotated row*: "Seat numbers in a circular theatre row start where the usher began counting."
  3. Edge: one element · `nums=[8], target=8 → 0` · *A single locker*: "Only one locker, and it's the one you want."
- **Limits:** length 1–12, distinct values −99…99, a sorted list rotated at most once ("Values must be distinct and form a sorted list rotated once"), target −99…99.

### P06 · Reverse Linked List (#206) · Easy · Stacks & Linked Lists

- **Explainer:** Input: nodes enter with arrows and scenario names. Goal: the same nodes with arrows pointing the other way (ghost preview). Answer: output list rises below. Watch out: "Return the new head: the old last node."
- **Hint:** "To flip one arrow without losing the rest of the list, what must you hold on to first?"
- **Watch out:** "If you flip an arrow before saving the next node, the rest of the list is lost."
- **Approach `iterative` (default), signature "flip one arrow, walk on":** panel `list` (LinkedListView) with tags `prev`, `curr`, `next`; each flip redraws one arrow backward (`connect`); a `range` band "reversed" grows from the left. Counter: "arrows flipped". Steps: `init`, `save-next`, `flip`, `advance`, `return`. Key moments: "First arrow flipped", "New head".
- **Approach `recursive`, signature "dive to the end, flip on the way back":** panels `list`, `calls` (CallStackView). Calls push down to the tail; on each return the arrow `head.next.next = head` flips and the frame pops with its return value. Counter: "calls". Steps: `init`, `call`, `base`, `flip`, `return-up`, `return`. Key moments: "Reached the tail", "Unwinding". Final "Same answer, more work" compares extra memory (call depth) rather than time.
- **Examples:**
  1. `head=[1,2,3,4] → [4,3,2,1]` · *Replay edits newest first*: "An editor's history: Typed, Bolded, Moved, Deleted. Undo shows them in reverse."
  2. `head=[7,3] → [3,7]` · *Drive the route back*: "A two-stop route from Home to Office, reversed for the drive back."
  3. Edge: empty · `head=[] → []` · *An empty queue*: "Nothing queued, nothing to reverse."
- **Limits:** 0–8 nodes, values 0…99.

### P07 · Invert Binary Tree (#226) · Easy · Trees

- **Explainer:** Input: nodes enter level by level with scenario names. Goal: a vertical mirror axis; ghost preview of the mirrored tree. Answer: the mirrored tree is the output. Watch out: "Every level flips, not just the root's children."
- **Hint:** "If both subtrees of a node were already mirrored, what is left to do at that node?"
- **Watch out:** "Swap children at every node, all the way down."
- **Approach `recursive-dfs` (default), signature "mirror from the bottom up":** panels `tree` (TreeView), `calls` (CallStackView). Calls descend; leaves return; each node `swap`s its subtrees as its call returns, so mirroring spreads upward. Counter: "nodes visited". Steps: `init`, `call`, `null`, `swap`, `return-up`, `return`. Key moments: "First swap", "Root swapped".
- **Approach `bfs-queue`, signature "mirror level by level, top down":** panels `tree`, `queue` (QueueView). The root enters the queue; each dequeued node `swap`s its children immediately, then its children `fly` into the queue; a level band shows progress. Counter: "nodes visited". Steps: `init`, `dequeue`, `swap`, `enqueue`, `return`. Key moments: "Root swapped", "Last level done".
- **Examples:**
  1. `root=[5,3,8,1,4,7,9] → [5,8,3,9,7,4,1]` · *Mirror an org chart*: "The same org chart, laid out for a right-to-left language." Names CEO, Ops, Tech, …
  2. `root=[2,1,3] → [2,3,1]` · *Flip a tournament bracket*: "Show the bracket from the other side of the stage."
  3. Edge: empty · `root=[] → []` · *No chart yet*: "An empty tree mirrors to an empty tree."
- **Limits:** 0–15 nodes, values 0…99, level-order input.

### P08 · Number of Islands (#200) · Medium · Graphs

- **Explainer:** Input: grid fades in (land filled, water empty). Goal: "Count groups of land connected up, down, left or right." Answer: each island gets a number label; output = count. Watch out: diagonal neighbours `rejected` ("diagonals don't connect").
- **Hint:** "When you step on unvisited land, how can you make sure you never count the rest of that island again?"
- **Watch out:** "Only up, down, left and right connect. Diagonals don't."
- **Approach `dfs-flood` (default), signature "ink that runs deep first":** panels `grid` (GridView), `calls` (CallStackView). On new land, the island counter ticks and a flood follows one path as deep as it can (path overlay), back-tracking at dead ends; visited cells take the island number. Counter: "cells visited". Steps: `init`, `scan`, `new-island`, `visit`, `dead-end`, `return`. Key moments: "New island", "Island sealed".
- **Approach `bfs-flood`, signature "ripples outward":** panels `grid`, `queue`. On new land, cells are visited in rings by distance from the first cell (ring index shown small); the queue feeds the wavefront. Counter: "cells visited". Steps: `init`, `scan`, `new-island`, `dequeue`, `enqueue`, `return`. Key moments: "New island", "Island sealed".
- **Examples:**
  1. 4×5 `["11000","11010","00100","00011"] → 4` · *Count islands on a sailing chart*: "Each 1 is land on the chart. How many separate islands must the route avoid?"
  2. 3×3 `["111","010","111"] → 1` · *One wildfire or several?*: "Burned cells on a map. Is this one connected fire?"
  3. Edge: no land · 2×3 `["000","000"] → 0` · *Open ocean*: "No land anywhere."
- **Limits:** 1–8 rows, 1–8 columns, cells 0/1.

### P09 · Course Schedule (#207) · Medium · Graphs

- **Explainer:** Input: course nodes and prerequisite arrows (`b → a` means b before a), with scenario names. Goal: "Can every course be finished?" Answer: a valid order is shown as numbered badges, output `true`; or the cycle is drawn `rejected`, output `false`. Watch out: a cycle `rejected`.
- **Hint:** "Which courses can you take right now? What changes once you've taken them?"
- **Watch out:** "A cycle of prerequisites makes it impossible."
- **Approach `kahn-bfs` (default), signature "peel off what's ready":** panels `graph` (GraphView with in-degree badges), `queue`. Ready courses (in-degree 0) `fly` into the queue; taking one fades its outgoing edges and counts badges down (`value`). Leftover nodes at the end are the cycle (`rejected`). Counter: "courses taken". Steps: `init`, `count-indegree`, `enqueue`, `take`, `decrement`, `return`. Key moments: "Course unlocked", "Stuck: a cycle remains" or "All courses taken".
- **Approach `dfs-cycle`, signature "follow the trail, catch the loop":** panels `graph`, `calls`. Nodes in three states (unvisited `default`, on the current path `active` with a trail overlay, finished `done`); meeting an `active` node draws the back-edge `rejected`. Counter: "edges followed". Steps: `init`, `visit`, `follow`, `back-edge`, `finish`, `return`. Key moments: "Cycle found" or "No cycles".
- **Examples:**
  1. `n=4, prerequisites=[[1,0],[2,0],[3,1],[3,2]] → true` · *Plan a degree*: "Intro first, then Data Structures and Databases, then Systems Design."
  2. `n=3, prerequisites=[[0,1],[1,2],[2,0]] → false` · *A build that can't start*: "Compile needs Link, Link needs Package, Package needs Compile."
  3. Edge: no prerequisites · `n=2, prerequisites=[] → true` · *Independent onboarding tasks*: "Two tasks with no order between them."
- **Limits:** 1–8 courses, 0–12 prerequisite pairs, no duplicates, no self-loops.

### P10 · Climbing Stairs (#70) · Easy · Dynamic Programming

- **Explainer:** Input: a staircase of n steps. Goal: "Count the different sequences of 1-step and 2-step moves that reach the top." Answer: for small n, each sequence draws as a path; output = count. Watch out: "Order matters: 1+2 and 2+1 are different ways."
- **Hint:** "Your last move was either 1 step or 2 steps. How many ways led to each of those spots?"
- **Watch out:** "1 then 2 and 2 then 1 count as two different ways."
- **Approach `recursion`, signature "the call tree explodes":** panels `calls` (RecursionTreeView), call counter. Every `f(n)` spawns `f(n−1)` and `f(n−2)`; identical subtrees get the same faint label so repetition is visible. Counter: "calls". Steps: `init`, `call`, `base`, `combine`, `return`. Key moments: "Same work again"; final "Same answer, more work".
- **Approach `memo`, signature "the tree gets pruned":** panels `calls`, `memo` (DPTableView 1-D). The same tree, but repeated calls become small "memo" stubs and the memo row `fill`s. Counter: "calls". Steps: `init`, `call`, `base`, `memo-hit`, `store`, `return`. Key moments: "Memo hit"; final "Same answer, more work".
- **Approach `bottom-up` (default), signature "each step is the sum of the two below":** panel `stairs` (DPTableView 1-D drawn as a staircase); two arrows from steps i−1 and i−2 into step i, which `fill`s; rolling variables `a`, `b` shown as pointer tags. Counter: "steps filled". Steps: `init`, `loop`, `combine`, `shift`, `return`. Key moment: "Same rule every step".
- **Examples:**
  1. `n=4 → 5` · *Climb to the office*: "Four steps to the door, taking one or two at a time."
  2. `n=5 → 8` · *Pay $5 with $1 and $2 coins in order*: "A vending machine takes coins one by one; how many coin sequences make $5?"
  3. Edge: one step · `n=1 → 1` · *A single step*: "Only one way: one step."
- **Limits:** n 1–8 for every approach (the recursion tree must stay legible).

### P11 · Longest Common Subsequence (#1143) · Medium · Dynamic Programming

- **Explainer:** Input: two strings as two rows of cells with scenario labels. Goal: "Find the longest sequence of characters that appears in both, in order, not necessarily together." Answer: matched characters `found` in both rows, connected by lines that never cross; output = length. Watch out: crossing lines `rejected` ("order must be kept").
- **Hint:** "Compare the last characters. If they match, what's left? If they don't, which two smaller questions remain?"
- **Watch out:** "Characters must keep their order in both strings, but don't have to be next to each other."
- **Approach `dp-table` (default), signature "fill the table, then walk back":** panels `text1`, `text2` (StringViews on the table's edges), `dp` (DPTableView 2-D). Each cell `fill`s with dependency arrows (diagonal on match, else up and left with the larger highlighted); after filling, the backtrack path lights up and the matched characters turn `found` in both strings. Counter: "cells filled". Steps: `init`, `loop`, `match`, `skip`, `backtrack`, `return`. Key moments: "Match: diagonal + 1", "Answer in the corner".
- **Approach `two-row`, signature "only two rows alive":** panel `dp` with just `prev` and `curr` rows; after each row, `curr` slides up into `prev` (`move`) and the old row `exit`s. Counter: "cells kept in memory". Steps: `init`, `loop`, `match`, `skip`, `roll`, `return`. Key moment: "Rows roll"; final "Same answer, less memory" comparison bars (memory instead of time).
- **Examples:**
  1. `text1="flower", text2="follow" → 4` · *How much of a typo survives*: "You typed 'follow' but meant 'flower'. Which letters line up in order?"
  2. `text1="gattaca", text2="tacgta" → 4` · *Compare two DNA fragments*: "How long is the longest shared sequence of bases?"
  3. Edge: nothing in common · `text1="abc", text2="xyz" → 0` · *Two unrelated codes*: "No character appears in both."
- **Limits:** each string 0–8 lowercase letters.

### P12 · Merge Intervals (#56) · Medium · Intervals

- **Explainer:** Input: interval bars drop onto a timeline in input order, with scenario names. Goal: "Combine every group of overlapping intervals." Answer: merged bars `found` on the output lane; output list. Watch out: touching intervals (`[2,4]`, `[4,7]`) merge.
- **Hint:** "If the intervals were in order of start time, when would the next one have to join the current group?"
- **Watch out:** "Intervals that touch at an end point overlap and must merge."
- **Approach `sort-and-sweep` (default), signature "sort, then stretch":** panel `timeline` (TimelineView). Bars first `move` into start order; a sweep line walks them; the current merged bar on the output lane stretches (`value` on its end) to absorb overlaps, or a new merged bar `enter`s. Counter: "intervals read". Steps: `init`, `sort`, `loop`, `extend`, `start-new`, `return`. Key moments: "Overlap: stretch", "Gap: new interval".
- **Approach `event-count`, signature "+1 at a start, −1 at an end":** panels `timeline` with event markers, `count` (SeriesView step line of active intervals). Events sort; the counter line steps up and down; a merged span opens when it leaves 0 and closes when it returns to 0 (starts before ends at the same point). Counter: "events read". Steps: `init`, `make-events`, `sort-events`, `open`, `close`, `return`. Key moments: "Span opens", "Span closes".
- **Examples:**
  1. `[[9,11],[14,16],[10,12],[15,17],[18,19]] → [[9,12],[14,17],[18,19]]` · *Merge busy blocks in a calendar*: "Five meetings by hour. When are you actually busy?"
  2. `[[2,4],[4,7]] → [[2,7]]` · *Back-to-back hotel bookings*: "One guest checks out on day 4 as the next checks in. The room is busy from day 2 to 7."
  3. Edge: one interval · `[[5,6]] → [[5,6]]` · *A single booking*: "Nothing to merge."
- **Limits:** 1–8 intervals, 0 ≤ start ≤ end ≤ 24.

### P13 · Top K Frequent Elements (#347) · Medium · Arrays & Hashing

- **Explainer:** Input: values enter with scenario names. Goal: "Return the k values that appear most often." Answer: identical values group up and stack into columns by count; the k tallest `found`; output. Watch out: "Any order is fine; the answer is unique."
- **Hint:** "First count. Then: do you need to fully sort the counts to find the top k?"
- **Watch out:** "Return values, not counts. Any order is accepted."
- **Approach `heap`, signature "a small heap guards the top k":** panels `nums`, `count` (HashMapView), `heap` (HeapView, min-heap of size k). Counting: each value `fly`s into its count row (`value` increments). Then each (value, count) pushes into the heap with sift-up `swap`s; when the heap exceeds k, the root `exit`s with label "evicted". Counter: "heap operations". Steps: `init`, `count`, `push`, `sift`, `evict`, `collect`, `return`. Key moments: "Evicted the smallest", "Top k ready". Final "Same answer, more work" against bucket sort.
- **Approach `bucket-sort` (default), signature "shelves by frequency":** panels `nums`, `count`, `buckets` (BucketView, shelves 1…n). Counting as above; then each value `fly`s onto the shelf for its count; reading from the top shelf down collects k values (`found`). Counter: "items placed". Steps: `init`, `count`, `place`, `scan-shelf`, `take`, `return`. Key moments: "Highest shelf first", "k collected".
- **Examples:**
  1. `nums=[4,1,4,2,1,4,3], k=2 → [4,1]` · *Tonight's top 2 dishes*: "Each number is a dish ordered. Which two were ordered most?" Names: 1 Pasta, 2 Soup, 3 Salad, 4 Pizza.
  2. `nums=[7,7,8,9,9,9], k=1 → [9]` · *The most common error code*: "A log of error codes. Which one should be fixed first?"
  3. Edge: one value · `nums=[5], k=1 → [5]` · *A single vote*: "One vote cast; it's the winner."
- **Limits:** length 1–12, values 0…20, 1 ≤ k ≤ number of distinct values, and the top k must be unique ("The top k values must be clear: no tie at position k").

## 10. Visual reference

- **VS-60** `docs/design/prototype-two-sum.html` is the approved look and feel: layout, spacing, type, colours, cell sizes, pointer tags, arcs, the scenario strip, the need/probe row, `fly` and `link`, the pair grid, comparison bars, the player bar and the reveal transition. The production Two Sum page must match it in light and dark at 1280px and 390px (visual regression baselines may be taken from it).
- **VS-61** Where this spec and the prototype disagree, this spec wins. Known differences the build must apply: the mobile player bar is fixed to the bottom (prototype: not fixed); the catalogue, About and deep links exist (prototype: single page); Python, JavaScript and TypeScript only.

## 11. Non-functional requirements

- **NFR-1 Performance:** catalogue interactive < 2 s on a mid-range phone over 4G; problem first frame < 1.5 s after the API response; 60 fps transitions at every maximum input; each problem's tracers and panels are a separate code-split chunk.
- **NFR-2 Accessibility:** WCAG 2.1 AA; all controls keyboard operable with visible focus; the visualization has `role="img"` and an `aria-label` from the narration plus key state ("left = 2, right = 5"); no meaning by colour alone; zero serious or critical axe violations on every screen in both themes and at 375px.
- **NFR-3 Responsive:** usable at 375px; no horizontal page scroll.
- **NFR-4 Themes:** light and dark; switching mid-playback keeps frame and play state.
- **NFR-5 Security:** read-only API; CSP allowing only same-origin scripts and styles (plus the theme pre-paint script by hash); no user content rendered as HTML; custom inputs parsed as data; external links `rel="noopener noreferrer"`.
- **NFR-6 Privacy:** no cookies, no analytics, no third-party requests at runtime (fonts self-hosted).
- **NFR-7 Deployment:** `docker compose up --build` starts db, app and web from a fresh clone with no manual steps; served at `stepwise.zilpelwar.com` behind the host's reverse proxy.
- **NFR-8 Runtime profile:** API on port 3000, web on port 8080, `GET /health` → `200 {"status":"ok"}` within 180 seconds of `docker compose up --build`.

## 12. Edge cases

- **EC-1** Unknown slug → Not found screen.
- **EC-2** Malformed deep-link parameters → FR-49 fallbacks, never a crash.
- **EC-3** Language switched mid-playback → same frame; highlight moves to the equivalent lines; playback continues.
- **EC-4** Approach switched → frame 0, paused; the lead panel does not jump.
- **EC-5** Resize or rotate mid-playback → reflow; frame and play state kept; effect overlays (`link`) are re-measured.
- **EC-6** Custom input at the exact limits fits at 1024px without horizontal scroll.
- **EC-7** Empty inputs where allowed (empty string, list, tree) → a short valid trace `init`, checks, `return`.
- **EC-8** Custom input breaking a guarantee → the specific message, no run.
- **EC-9** Trace > 2,000 frames → "too large to animate", no run.
- **EC-10** Tab hidden during autoplay → paused, stays paused.
- **EC-11** Reduced motion → no transitions; scrubber and autoplay work.
- **EC-12** localStorage unavailable → works without persistence.
- **EC-13** API unreachable → error state with "Try again".
- **EC-14** Theme switched mid-playback → colours update, frame and play state kept.
- **EC-15** Clipboard unavailable → select the text and show "Press Ctrl+C to copy".
- **EC-16** Rapid → / ← presses → one frame per press; in-flight `fly` chips are removed; no stacked animations.
- **EC-17** Reveal while the explainer plays → explainer stops; reveal runs; solution starts paused at frame 0.
- **EC-18** `view=solution` link → Stage 2 directly, no reveal transition; slug remembered as revealed.
- **EC-19** Hide solution while playing → playback stops; Stage 1 shows the explainer's last frame without autoplay.
- **EC-20** Example changed in Stage 1, then revealed → Stage 2 opens on that example (and the other way round).
- **EC-21** Problem without `watchOut` → three chapters, three markers.
- **EC-22** Hint shown, solution revealed and hidden → the hint stays visible for the visit.
- **EC-23** Custom input → no scenario strip, no names, narration still reads correctly (EN-10).

## 13. Acceptance criteria

- **AC-1** All 13 problems are published with every approach in §9, 3 examples with scenarios, and code in Python, JavaScript and TypeScript.
- **AC-2** Every check in §7.6 passes, including `tsc --strict` on all TypeScript snippets and all three languages against every `tests.json` case in the verifier image.
- **AC-3** Step-key consistency (EN-13–EN-15) holds for every approach.
- **AC-4** The signature check (EN-26) passes for every problem with 2+ approaches.
- **AC-5** Every screen passes axe (no serious/critical) in both themes and at 375px.
- **AC-6** A fresh clone serves the catalogue on 8080 and `/health` returns `{"status":"ok"}` within 180 s.
- **AC-7** No summary over 600 chars; disclaimer footer on every screen.
- **AC-8** Every problem opens in Stage 1 with no solution code in the DOM; the reveal finishes within 500 ms and is instant with reduced motion.
- **AC-9** Two Sum matches the prototype (VS-60) at 1280px and 390px in both themes.
- **AC-10** The About page's "How Stepwise was built" section links to the build documents (FR-44).

## 14. Build record (portfolio)

The repository is part of the portfolio. These product documents are committed and kept current:

- **CT-9** `docs/design/prototype-two-sum.html` (provided) and `docs/design/README.md`: what the prototype decided and why (two-stage flow, signatures, scenarios, sizes).
- **CT-10** `README.md` opens with a one-paragraph product summary, a screenshot of Two Sum's key moment, the live URL, and a "How it was built" section that names the agent harness and links to `SPEC.md`, `docs/PLAN.md`, `docs/DECISIONS.md` and the auto-mode report when present.

## 15. Future (out of scope)

**Phase B, practice sandbox (spec only, not built now).** The engine must not block it:
- The learner writes their own solution in Python or JavaScript in an editor beside the visualization. Code runs in the browser only: Python in Pyodide inside a Web Worker, JavaScript in a Web Worker with no DOM or network access; a time limit (2 s) and step limit stop runaway code.
- The learner's code is run against the problem's `tests.json` with pass/fail per case.
- Stretch: the learner's code drives the animation. The worker records the values of the problem's declared variables after each line, and a per-problem adapter turns those snapshots into `Frame`s using the same panels. This is why Frames hold full panel state and variable names are fixed per problem.
- Practice mode: pause before each key moment and ask "What happens next?" with 2–3 choices.

**Other future work:** more problems (rest of Blind 75, NeetCode 150), side-by-side approach comparison with synchronized counters, pattern pages.
