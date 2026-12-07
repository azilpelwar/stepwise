# Spec audit

| ID | SPEC line | Requirement | Status | Evidence |
|---|---|---|---|---|
| FR-1 | 76 | App shell: brand mark + "Stepwise" on the left; nav "Problems" (/) and "About" (/about); theme toggle on th... | delivered | e2e/shell.spec.ts "brand, nav and the footer": brand mark + Stepwise, Problems/About nav (Problems aria-current), theme toggle; catalogue.spec 375px: bottom nav shown, top nav hidden. /about itself is FR-43 (not built yet). |
| FR-2 | 77 | Footer on every screen: "Not affiliated with LeetCode. Problem summaries, examples and scenarios are origin... | delivered | Footer lives in AppLayout, so every route has it; e2e/shell.spec.ts checks the exact text on /, /p/two-sum and an unknown route. About and the real Problem screen are later slices and inherit it. |
| FR-3 | 81 | Header: title "Problems", description "13 interview problems, explained step by step.", progress readout "N... | partial | e2e/catalogue.spec.ts: h1 "Problems", exact description, "0 of 1 viewed" / "1 of 1 viewed" from stepwise.viewed ∩ known slugs, Start with Two Sum / Continue (D-027). Only 1 of 13 problems in content, so the readout shows "of 1" until content lands. |
| FR-4 | 82 | Filters in one row (wraps on mobile): search (title or LeetCode number, case-insensitive, trimmed, 0–60 cha... | partial | e2e + Catalogue.test.tsx + catalogueFilters.test.ts: search (title or exact LC number, trimmed, maxLength 60), difficulty/status chips, pattern select, AND, URL ?q=&difficulty=&pattern=&status= with replace, unknown values ignored; search box re-syncs from the URL q (nav to / clears it; Catalogue.test.tsx). One row: e2e at 1280px asserts search, pattern select and both chip groups share the same top (±4px), screenshot .harness/screenshots/catalogue-1280.png; wraps on small screens (375px e2e). Verified on real data with only Two Sum / 1 pattern; multi-pattern behaviour proven only on component-test fixtures. |
| FR-5 | 83 | One section per pattern (name, count). Each row: LeetCode number, title, difficulty (status dot + text), ap... | partial | e2e: section "Arrays & Hashing" with count, row #1 Two Sum, EASY StatusDot, "2 approaches", scenario "Spend a gift card exactly", Viewed text cue, bookmark toggle, link /p/two-sum. One section only on real data (1 of 13 problems); /p/:slug is a placeholder until the Problem slice. |
| FR-6 | 84 | States: loading = skeleton rows; empty = "No problems match these filters" + "Clear filters"; error = the A... | delivered | e2e: loading = the real /api/problems held ~1 s (route.continue), skeleton (role status "Loading problems") shown, then the Two Sum row; empty "No problems match these filters" + Clear filters; error: the 503 from /api/problems is stubbed with route.fulfill (there is no real way to make the local API fail), shows the API message + Try again, which recovers against the real API. Also Catalogue.test.tsx for all three states. |
| FR-7 | 88 | Header band: LeetCode number + title (h1), difficulty, pattern chip, approach selector (Stage 2 only, segme... | planned | |
| FR-8 | 95 | Summary (≤ 600 characters). | planned | |
| FR-9 | 96 | Input / Output definition: one row per parameter (name in monospace, type chip, one-line description) and o... | planned | |
| FR-10 | 97 | Constraints: collapsible; expanded on desktop, collapsed on mobile. | planned | |
| FR-11 | 98 | Three example cards. Each shows: label ("Example 1", "Example 2", "Edge: <edge>"), a mini preview (the lead... | planned | |
| FR-12 | 101 | Scenario strip at the top of the visualization area: icon in an icon well, label "Real world", scenario tit... | planned | |
| FR-13 | 102 | The lead panel shows each input element's scenario name under its index (e.g. "Notebook" under index 1) whe... | planned | |
| FR-14 | 103 | A 6–20 frame animation on the selected example in chapters Input → Goal → Answer → Watch out (Watch out onl... | planned | |
| FR-15 | 104 | The explainer shows what, never how: only panels that represent inputs and output, plus a target/goal badge... | planned | |
| FR-16 | 105 | Autoplay once per problem per browser after 400 ms; later visits and reduced-motion users start paused at f... | planned | |
| FR-17 | 108 | Skeleton lines shaped like code (no real code in the DOM), lock icon, "Solution hidden", "Try it yourself f... | planned | |
| FR-18 | 109 | "Show a hint" (secondary) replaces itself with the hint (≤ 160 chars). "Reveal solution" (primary) runs the... | planned | |
| FR-19 | 115 | Problem bar: example label and scenario title, input → output in monospace, "Show problem" (expands the ful... | planned | |
| FR-20 | 116 | Insight callout: 1–2 sentences (≤ 220 chars) for the selected approach, lightbulb icon in an icon well. | planned | |
| FR-21 | 117 | The visualization card renders the selected approach's panels and signature animation (§6.4, §9). Switching... | planned | |
| FR-22 | 118 | Complexity card: table of every approach (name, "optimal" chip on the default, time, space, one-line why); ... | planned | |
| FR-23 | 119 | When a problem has 2+ approaches, the final frame of each non-default approach is a comparison key moment w... | planned | |
| FR-24 | 125 | Play / Pause / Toggles autoplay; at the last frame it reads "Replay" / Space (not in a text field or on a b... | planned | |
| FR-25 | 126 | Step back / forward / One frame; disabled at the ends / ← / → / | planned | |
| FR-26 | 127 | Jump to start / end / / Home / End / | planned | |
| FR-27 | 128 | Previous / next key moment / Stage 1: chapters. Stage 2: key moments. Disabled when none / Shift+← / Shift+→ / | planned | |
| FR-28 | 129 | Scrubber / Range over all frames; markers clickable; dragging renders without transitions / Arrows when foc... | planned | |
| FR-29 | 130 | Speed (Stage 2 only) / 0.5×, 1×, 2×, 4×; 1× = 900 ms per frame / — / | planned | |
| FR-30 | 131 | Readout / "Step 12 of 48" / — / | planned | |
| FR-31 | 133 | Autoplay holds each key-moment frame for 2.5× the frame duration. | planned | |
| FR-32 | 134 | Autoplay pauses when the tab is hidden and stays paused. | planned | |
| FR-33 | 135 | Changing input, example or approach resets to frame 0, paused. Changing language keeps frame and play state. | planned | |
| FR-34 | 136 | Speed and language persist (stepwise.speed, stepwise.lang). | planned | |
| FR-35 | 137 | The last frame of the default approach adds the slug to stepwise.viewed. | planned | |
| FR-36 | 141 | Tabs in fixed order Python, JavaScript, TypeScript; default the stored language, else Python. "Copy code" c... | planned | |
| FR-37 | 142 | Line numbers, JetBrains Mono, ligatures off, monochrome highlighting (keywords weight 500; comments muted; ... | planned | |
| FR-38 | 143 | Current-step lines: accent-soft-strong background, 3px accent bar on the left, line number in accent text. ... | planned | |
| FR-39 | 147 | Key–value list of vars in insertion order, names exactly as in code. A changed value shows accent text, a d... | planned | |
| FR-40 | 151 | Chips "Example 1", "Example 2", "Edge: …", "Custom". Custom opens the problem's form (§7.5); Run validates;... | planned | |
| FR-41 | 152 | Custom input has no scenario: the scenario strip is hidden and cells show no names. | planned | |
| FR-42 | 156 | One sentence per frame (≤ 140 chars) in a band under the visualization, announced via aria-live="polite". K... | planned | |
| FR-43 | 160 | Sections: what Stepwise is; how a problem works (two stages, scenarios, approaches); player shortcuts table... | delivered | /about (web/src/pages/About.tsx): What Stepwise is; How a problem works (two stages, scenarios, approaches); player shortcuts table with the FR-24..FR-28 keys (Space, ←/→, Home/End, Shift+←/Shift+→, arrows on the scrubber); legend of the 9 §6.1 states + pointer tag + range band drawn with the real ArrayView; credits and disclaimer (FR-2 text); licence (solutions MIT). About.test.tsx + e2e/about.spec.ts (light, dark, 375px axe clean, no horizontal scroll), screenshots .harness/screenshots/about*.png. Static page, so no loading/empty/error states (SCREENS.md). |
| FR-44 | 161 | "How Stepwise was built": 3–5 sentences on the agent-harness workflow, then links to these files in the pub... | partial | 4 sentences on the harness workflow, then SPEC.md, docs/PLAN.md, docs/DECISIONS.md, docs/design/prototype-two-sum.html linked to ${VITE_REPO_URL}/blob/main/<path> (new tab, rel noopener noreferrer); unset/empty/non-http VITE_REPO_URL → file names only (About.test.tsx both ways; e2e with the compose default https://github.com/azilpelwar/stepwise). docs/auto/REPORT.md is linked only when it exists at build time (vite.config.ts sets VITE_HAS_REPORT; compose passes docs/auto as the `autodocs` build context): it does not exist yet, so the link is not shown. Docker image build not verified here (npm ci inside docker fails in this sandbox); vite build with VITE_REPO_URL verified locally. |
| FR-45 | 165 | Problems are listed in pattern order (§8.1), then sortOrder. | partial | API orders by pattern sortOrder, problem sortOrder, lcNumber (test/catalog.test.ts with 5 rows); real data has 1 problem; catalogue UI not built |
| FR-46 | 166 | Each problem has 1–3 approaches in fixed order; exactly one is the default (optimal). | partial | validator enforces 1-3 approaches, one default (test/content-seed.test.ts); served for P01 only, 12 problems pending |
| FR-47 | 167 | Each approach has code in exactly three languages: python, javascript, typescript. | partial | validator requires .py/.js/.ts per approach; P01 served with 3 languages; 12 problems pending |
| FR-48 | 168 | Each problem has exactly 3 examples; each example has a scenario (§8.3). | partial | validator requires exactly 3 examples with scenarios; P01 served; 12 problems pending |
| FR-49 | 169 | Deep link: /p/:slug?view=<problem/solution>&approach=<key>&lang=<language>&ex=<1/2/3>&frame=<n> or &in=<bas... | planned | |
| FR-50 | 173 | Bookmarks toggle the slug in stepwise.bookmarks. | delivered | e2e: bookmark toggle aria-pressed, stepwise.bookmarks = ["two-sum"], persists across reload, drives the Bookmarked filter. Problem-screen bookmark (FR-7) is a later slice. |
| FR-51 | 174 | Without localStorage the app works fully, without persistence and without an error. | partial | web/src/lib/storage.ts is the only localStorage access (theme included); e2e "works without localStorage" (getItem/setItem throw): catalogue renders, bookmark works for the visit, theme toggles, no page error. Problem and About screens not built yet. |
| FR-52 | 175 | Theme follows the OS until chosen; the choice persists (theme). | delivered | e2e/shell.spec.ts: follows emulated OS dark/light until chosen, toggle persists `theme`, survives reload, then ignores OS changes; pre-paint script in index.html. |
| FR-53 | 183 | GET /api/patterns / [{ slug, name, description, sortOrder, problemCount }], only patterns with problems / | delivered | GET /api/patterns returns only arrays-hashing with problemCount 1, seen on `tsx src/server.ts` against the dev Postgres + curl (2026-12-07); test/catalog.test.ts |
| FR-54 | 184 | GET /api/problems / [{ slug, lcNumber, title, difficulty, pattern, sortOrder, approachCount, scenarioTitle ... | delivered | GET /api/problems exact shape incl. scenarioTitle "Spend a gift card exactly", seen on `tsx src/server.ts` against the dev Postgres + curl (2026-12-07); test/catalog.test.ts |
| FR-55 | 185 | GET /api/problems/:slug / Full problem (below) / | delivered | GET /api/problems/two-sum full shape (3 examples, 2 approaches x 3 languages), seen on `tsx src/server.ts` against the dev Postgres + curl (2026-12-07); test/catalog.test.ts |
| FR-56 | 186 | GET /health / 200 {"status":"ok"} once seeding is done / | delivered | server listens only after migrate + seed (src/server.ts); /health 200 {"status":"ok"}, seen on `tsx src/server.ts` against the dev Postgres + curl (2026-12-07). Not yet re-run via docker compose |
| FR-57 | 220 | Unknown slug → 404 {"error":"not_found","message":"Problem not found"}. | delivered | curl /api/problems/nope and --path-as-is /api/problems/../x → 404 exact body, seen on `tsx src/server.ts` against the dev Postgres + curl (2026-12-07); malformed slugs in test/catalog.test.ts |
| FR-58 | 221 | Responses carry Cache-Control: public, max-age=300 and an ETag from the content hash; If-None-Match returns... | delivered | Cache-Control public, max-age=300 + strong ETag; If-None-Match → 304 size 0, seen on `tsx src/server.ts` against the dev Postgres + curl (2026-12-07); weak/list/* forms in test/catalog.test.ts |
| FR-59 | 222 | Code lines arrive with step markers removed and tokens pre-classified (kw, num, str, com, id, punct, ws). | delivered | markers stripped, tokens kw/num/str/com/id/punct/ws in /api/problems/two-sum, seen on `tsx src/server.ts` against the dev Postgres + curl (2026-12-07); test/content-tokenize.test.ts |
| VS-1 | 226 | Built only from the project's design system (its design-system rules and tokens.css): one accent, accent-so... | partial | Component tests: every §6.1 state uses only var(--ds-*) tokens (viz.css) and has a shape/text cue (check badge, strike-through, 'best', ring/outline weight) - ArrayView/HashMapView/PairGridView tests. Not yet seen on a screen. |
| VS-2 | 227 | Fonts: Inter 400/500 for UI; JetBrains Mono 400/500 for code and data values only, tabular numerals, ligatu... | partial | viz.css: values JetBrains Mono, ligatures off, tabular-nums (17px / 15px <640px). Fonts self-hosted already (main.tsx). Not yet seen on a screen. |
| VS-3 | 243 | Pointer tags: pill chips with a caret, text = the variable name exactly as in code; primary pointer in acce... | partial | ArrayView.test: pill tags with caret, name as given, primary marked, stacking (22px per level), -1/length slots 'before start'/'past end'. No screen yet. |
| VS-10 | 251 | ArrayView: cells (value, index, optional scenario name below), pointer tags, range bands, arcs between cell... | partial | web/src/viz/primitives/ArrayView.tsx + ArrayView.test.tsx (values, index, names, pointers, ranges w/ brackets, arcs incl. self-loop, folds, empty). Schema engine/schemas/array.ts. No screen yet. |
| VS-11 | 252 | HashMapView: rows key → value (+ optional scenario name), dashed "x → not found" row for a miss, empty plac... | partial | HashMapView.tsx + test: key→value rows, names, dashed 'x → not found' miss row (fly target), 'empty' outline, set mode. Schema hashmap.ts. No screen yet. |
| VS-12 | 253 | StackView: vertical, "top" label, push from above, pop up and out / P02, P06, P07 / | planned | |
| VS-13 | 254 | QueueView: horizontal, "front"/"back" labels / P07, P08, P09 / | planned | |
| VS-14 | 255 | LinkedListView: node boxes, next arrows, null terminal, pointer tags; arrow re-targeting redraws the curve ... | planned | |
| VS-15 | 256 | TreeView: tidy layout, 40px circles, per-node badge, subtree swap animates positions, optional mirror axis ... | planned | |
| VS-16 | 257 | GraphView: nodes + directed edges, in-degree badges, layered layout when acyclic else circular, authored co... | planned | |
| VS-17 | 258 | GridView: cells with row/col indices, value, label (island number), ring index (BFS distance) / P08 / | planned | |
| VS-18 | 259 | DPTableView: 1-D or 2-D, header labels, dependency arrows into the active cell, backtrack path / P10, P11 / | planned | |
| VS-19 | 260 | CallStackView: frames fn(args), top highlighted, return value shown one step before pop / P06, P07, P08, P10 / | planned | |
| VS-20 | 261 | RecursionTreeView: call tree, memo hits as small "memo" stubs, call counter / P10 / | planned | |
| VS-21 | 262 | TimelineView: number line, interval bars on lanes, sweep line, output lane, event markers +1/−1 / P12 / | planned | |
| VS-22 | 263 | HeapView: tree with array form below, linked by index, sift swaps in both / P13 / | planned | |
| VS-23 | 264 | BucketView: labelled shelves (frequency 1…n), items drop onto shelves / P13 / | planned | |
| VS-24 | 265 | SeriesView: line with points over days, labelled reference line, profit bracket, ghost "best" bracket / P03 / | planned | |
| VS-25 | 266 | PairGridView: upper-triangle grid of (i, j) pairs, fills with the checked value; "k of n pairs checked" / P... | partial | PairGridView.tsx + test: upper triangle, filled values/states, 'k of n pairs checked', fill motion, muted negatives. Schema pairgrid.ts. No screen yet. |
| VS-26 | 267 | StringView: characters as cells; characters can collapse out (used for "remove pairs") / P02, P04, P11 / | planned | |
| VS-27 | 269 | Universal pieces: scenario strip, narration band, Variables panel, operation counter ("comparisons", "looku... | partial | primitives/universal/: ScenarioStrip, NarrationBand, Counter, ResultCard/OutputCard, ComparisonBars, VariablesPanel, TargetBadge, NeedRow + universal.test.tsx (incl. axe-core in jsdom). No screen yet. |
| VS-30 | 291 | Easing cubic-bezier(0.2, 0, 0, 1) everywhere; no bounce, overshoot, pulse or loop. | partial | engine/timing EASING used by viz.css (--viz-ease) and overlay WAAPI; no bounce/loop keyframes. Component tests only. |
| VS-31 | 292 | Durations scale with speed (2× halves, 4× quarters, 0.5× × 1.6). | partial | VizStage sets --viz-k = speed factor (test: 2x→0.5, 0.5x→1.6); overlay fly 400ms×factor (test 2x→200). Component tests only. |
| VS-32 | 293 | Stepping back renders the previous state with plain state transitions; fly and link play only when stepping... | partial | EffectOverlay.test: fly/link/fold play only on 'forward-one'; 'plain'/'none' render static. Needs the player wiring in the problem screen. |
| VS-33 | 294 | Scrubbing and jumps render without transitions. A new step cancels running transitions and removes in-fligh... | partial | EffectOverlay.test: new frame cancels in-flight animations and removes chips; rapid steps never stack chips; jumps add .viz-noanim (no transitions). Component tests only. |
| VS-34 | 295 | Animate transform and opacity (plus colour on state changes); 60 fps. | partial | Overlay animates transform/opacity (+ stroke-dashoffset for link draw); CSS transitions colour/transform/opacity only. 60 fps not measured yet. |
| VS-35 | 296 | Reveal transition (≤ 500 ms): the locked card fades (150 ms) while the problem card collapses into the prob... | planned | |
| VS-36 | 297 | prefers-reduced-motion: reduce: every transition is instant, including reveal, fly and link; autoplay still... | partial | Reduced motion: VizStage .viz-noanim, overlay plays no chips/animations and draws links instantly (test). @media rule in viz.css. Not checked in a browser screen yet. |
| VS-40 | 301 | Every approach has a signature: the one visual idea that shows why it works and what it costs. §9 defines i... | partial | P01 signatures (every pair visibly / remember then look up) in two-sum tracers + layout; tests only, no screen yet; 12 problems pending |
| VS-41 | 302 | Two approaches of the same problem must differ in at least two of: panel set, motion vocabulary used, and w... | partial | P01: panel sets, motions and counters differ (checkSignatures in two-sum.test.ts); 12 problems pending |
| VS-42 | 303 | The optimal approach's signature must make its key insight visible on screen at the key moment (e.g. Two Su... | partial | P01 hash map: probe fly to the hit row + link to the partner cell on "Found the pair" (two-sum.test.ts); not seen on screen yet |
| VS-43 | 304 | Non-optimal approaches must make their cost visible as it grows (a grid of pairs filling up, a recursion tr... | partial | P01 brute force: pair grid fills per check, counter climbs, ends on comparison bars (two-sum.test.ts); not seen on screen yet; 12 problems pending |
| VS-50 | 308 | Visualization area: card, 32px padding desktop / 16px mobile; panel titles small uppercase muted (code-like... | partial | VizStage: 32px/16px padding, small uppercase titles, <Code> keeps case, hairline side rows (VizStage.test). No screen yet. |
| VS-51 | 309 | Array/grid/string cells 52px desktop, 38px mobile; tree/graph nodes 40px; values 17px mono (15px mobile). | partial | 52px/10px cells, 38px/6px <640px (useCompact), values 17/15px (ArrayView.test geometry). No screen yet. |
| VS-52 | 310 | Arrows and connectors 1.5px with round caps; DP dependency arrows curve around numbers. | partial | Arcs/links stroke 1.5 round caps (viz.css); DP arrows belong to DPTableView (later). Partial by design. |
| VS-53 | 311 | Empty structures render their outline with "empty", never blank space. | partial | 'empty' outline for ArrayView, HashMapView, PairGridView (tests). Other structures are later slices. |
| VS-54 | 312 | Both themes designed together; every state meets contrast in both. | partial | viz.css uses only light/dark tokens (+ slate15 per theme); dark rendering spot-checked on a throwaway harness screenshot; contrast to be proven by e2e axe on the problem screen. |
| VS-55 | 313 | At 1024px, the maximum custom input of every problem fits without horizontal scroll. Under 640px, ArrayView... | planned | |
| VS-60 | 661 | docs/design/prototype-two-sum.html is the approved look and feel: layout, spacing, type, colours, cell size... | planned | |
| VS-61 | 662 | Where this spec and the prototype disagree, this spec wins. Known differences the build must apply: the mob... | planned | |
| EN-1 | 349 | A trace starts with step init and ends with step return carrying result. | planned | |
| EN-2 | 350 | Every frame has the full state of every panel the approach declares. | planned | |
| EN-3 | 351 | result on the final frame equals examples[i].expected (order-insensitive where the problem allows). | planned | |
| EN-4 | 352 | Every example yields at least one key moment for every approach. | planned | |
| EN-5 | 353 | ≤ 2,000 frames per trace. | planned | |
| EN-6 | 354 | Tracers and explainers are pure and deterministic. | planned | |
| EN-7 | 355 | Every ElementRef in effects points at an element that exists in that frame (or, for fly to a new element, i... | planned | |
| EN-8 | 356 | Explainer: chapters in order; input, goal, answer required; watch-out required when watchOut exists; 6–20 f... | planned | |
| EN-9 | 357 | The solution's lead panel uses the explainer's lead panel id (e.g. nums) so the reveal carries it over. | planned | |
| EN-10 | 358 | Trace narration may use scenario names when the example has them, and must read correctly without them (cus... | planned | |
| EN-11 | 374 | Pointer indices within [-1, cells.length]; −1 and length render as "before start" / "past end". | planned | |
| EN-12 | 382 | The API strips the marker and trailing whitespace before tokenizing and records keys in the line's steps. | delivered | marker + trailing whitespace removed, keys in steps (two-sum python line 5 steps ["compute-need"]), seen on `tsx src/server.ts` against the dev Postgres + curl (2026-12-07) |
| EN-13 | 383 | Every key a tracer emits (on the examples and 200 seeded random valid inputs) exists in all three languages... | planned | |
| EN-14 | 384 | Every key in code is emitted on at least one example. init and return exist in every language. | planned | |
| EN-15 | 385 | Variable names in pointer tags and Variables exist with identical spelling in all three code files. | planned | |
| EN-16 | 389 | LeetCode-style signatures: Python class Solution with type hints; JavaScript var fnName = function(...); Ty... | partial | verifier built; P01 6/6 runs via run-local (host Python 3.13, TS 5.9.3); verifier image not built in sandbox (B-1); 12 problems pending |
| EN-17 | 390 | Same algorithm, variable names and structure in all three, so highlighted lines correspond. JavaScript and ... | partial | P01 snippets: same names/structure in py/js/ts, step keys checked by runProblemChecks (EN-13/EN-14/EN-15); 12 problems pending |
| EN-18 | 391 | Idiomatic otherwise (Python dict/deque/heapq; JS/TS Map/Set/arrays; a tiny shared MinHeap class shown in a ... | partial | P01 uses dict / Map; 12 problems pending |
| EN-19 | 392 | ≤ 40 lines per approach per language where possible; at most one short comment per 10 lines. | partial | P01 snippets ≤ 12 lines, no comments; 12 problems pending |
| EN-20 | 393 | ListNode/TreeNode use LeetCode's definitions, shown in a collapsed "Definitions" block. | planned | |
| EN-21 | 407 | Inputs that break a problem guarantee are rejected with the specific message in §9. | partial | P01 inputs.validate rejects each limit with its message, pair rule with the §9 text (two-sum.test.ts); not yet wired to the custom-input form; 12 problems pending |
| EN-22 | 411 | Tracer vs reference: an independent TypeScript reference per problem is run on the examples and 200 seeded ... | partial | P01 tracers vs independent two-pointer reference on 3 examples + 200 seeded inputs (two-sum.test.ts); 12 problems pending |
| EN-23 | 412 | Snippets vs tests: each problem's tests.json (the 3 examples + ≥ 5 original edge cases) is run against ever... | partial | verifier built; P01 6/6 runs via run-local (host Python 3.13, TS 5.9.3); verifier image not built in sandbox (B-1); 12 problems pending |
| EN-24 | 413 | Explainer checks per example: EN-8. | planned | |
| EN-25 | 414 | Frame invariants: schema-valid panels, pointers in bounds, narration ≤ 140, starts init, ends return, ≥ 1 k... | planned | |
| EN-26 | 415 | Signature check: for problems with 2+ approaches, a test asserts VS-41 from the declared panel kinds, effec... | partial | P01 signature check in two-sum.test.ts; 12 problems pending |
| EN-27 | 416 | Visual regression on Example 1, light and dark: explainer last frame; for each approach, solution frame 0, ... | planned | |
| CT-1 | 454 | Every example has a scenario. The three scenarios of a problem come from three different domains (e.g. shop... | partial | P01 three scenarios from shopping / banking / scheduling (meta.json, S03); 12 problems pending |
| CT-2 | 455 | The scenario must be one where this exact problem, with these exact inputs, is a reasonable way to model th... | partial | P01 scenario answers match expected (explainer narration checked by EN-8); fit is a human check; 12 problems pending |
| CT-3 | 456 | Edge-case examples use their scenario to explain the edge (e.g. "Ana's 4 hours + Ana's 4 hours = 8, but one... | partial | P01 edge example explains duplicates with the Ana/Ben watch-out; 12 problems pending |
| CT-4 | 457 | Names are original, plain, ≤ 12 characters, and contain no brands or real people. | partial | validator enforces names ≤ 12 chars and count = element count; P01 names per D-028; originality/no-brands is a human check; 12 problems pending |
| CT-5 | 478 | Seeding at startup: validate, upsert in one transaction, re-seed only when the content hash changes, delete... | delivered | "content seeded" on first start, "content skipped" on restart, seen on `tsx src/server.ts` against the dev Postgres + curl (2026-12-07); invalid content exits 1 naming file+field, removed-problem delete, concurrent seeders: test/content-seed.test.ts |
| CT-6 | 479 | Summaries, examples, scenarios and tests are original; never LeetCode's text or example values. | partial | P01 summary/scenarios/tests original (summary from the approved prototype; scenarios from SPEC §9); 12 problems pending |
| CT-7 | 480 | Hints point at the idea without naming the algorithm or data structure. | partial | P01 hint verbatim from SPEC §9; 12 problems pending |
| CT-8 | 481 | Titles and numbers match leetcode.com; leetcodeUrl = https://leetcode.com/problems/<lc-slug>/. | partial | leetcodeUrl derived from the slug; P01 title/number match; 12 problems pending |
| CT-9 | 718 | docs/design/prototype-two-sum.html (provided) and docs/design/README.md: what the prototype decided and why... | planned | |
| CT-10 | 719 | README.md opens with a one-paragraph product summary, a screenshot of Two Sum's key moment, the live URL, a... | planned | |
| P01 | 487 | · Two Sum (#1) · Easy · Arrays & Hashing | partial | web/src/viz/problems/two-sum/ (explainer, brute-force/hash-map tracers per prototype, reference, inputs, layout) + two-sum.test.ts (runProblemChecks on 3 examples + 200 random, prototype frames); verifier 6/6. Not yet seen in the app (problem screen pending) |
| P02 | 502 | · Valid Parentheses (#20) · Easy · Stacks & Linked Lists | planned | |
| P03 | 515 | · Best Time to Buy and Sell Stock (#121) · Easy · Two Pointers & Sliding Window | planned | |
| P04 | 528 | · Longest Substring Without Repeating Characters (#3) · Medium · Two Pointers & Sliding Window | planned | |
| P05 | 541 | · Search in Rotated Sorted Array (#33) · Medium · Binary Search | planned | |
| P06 | 554 | · Reverse Linked List (#206) · Easy · Stacks & Linked Lists | planned | |
| P07 | 567 | · Invert Binary Tree (#226) · Easy · Trees | planned | |
| P08 | 580 | · Number of Islands (#200) · Medium · Graphs | planned | |
| P09 | 593 | · Course Schedule (#207) · Medium · Graphs | planned | |
| P10 | 606 | · Climbing Stairs (#70) · Easy · Dynamic Programming | planned | |
| P11 | 620 | · Longest Common Subsequence (#1143) · Medium · Dynamic Programming | planned | |
| P12 | 633 | · Merge Intervals (#56) · Medium · Intervals | planned | |
| P13 | 646 | · Top K Frequent Elements (#347) · Medium · Arrays & Hashing | planned | |
| NFR-1 | 666 | Performance: catalogue interactive < 2 s on a mid-range phone over 4G; problem first frame < 1.5 s after th... | planned | |
| NFR-2 | 667 | Accessibility: WCAG 2.1 AA; all controls keyboard operable with visible focus; the visualization has role="... | planned | |
| NFR-3 | 668 | Responsive: usable at 375px; no horizontal page scroll. | planned | |
| NFR-4 | 669 | Themes: light and dark; switching mid-playback keeps frame and play state. | planned | |
| NFR-5 | 670 | Security: read-only API; CSP allowing only same-origin scripts and styles (plus the theme pre-paint script ... | planned | |
| NFR-6 | 671 | Privacy: no cookies, no analytics, no third-party requests at runtime (fonts self-hosted). | planned | |
| NFR-7 | 672 | Deployment: docker compose up --build starts db, app and web from a fresh clone with no manual steps; serve... | planned | |
| NFR-8 | 673 | Runtime profile: API on port 3000, web on port 8080, GET /health → 200 {"status":"ok"} within 180 seconds o... | planned | |
| EC-1 | 677 | Unknown slug → Not found screen. | planned | |
| EC-2 | 678 | Malformed deep-link parameters → FR-49 fallbacks, never a crash. | planned | |
| EC-3 | 679 | Language switched mid-playback → same frame; highlight moves to the equivalent lines; playback continues. | planned | |
| EC-4 | 680 | Approach switched → frame 0, paused; the lead panel does not jump. | planned | |
| EC-5 | 681 | Resize or rotate mid-playback → reflow; frame and play state kept; effect overlays (link) are re-measured. | planned | |
| EC-6 | 682 | Custom input at the exact limits fits at 1024px without horizontal scroll. | planned | |
| EC-7 | 683 | Empty inputs where allowed (empty string, list, tree) → a short valid trace init, checks, return. | planned | |
| EC-8 | 684 | Custom input breaking a guarantee → the specific message, no run. | planned | |
| EC-9 | 685 | Trace > 2,000 frames → "too large to animate", no run. | planned | |
| EC-10 | 686 | Tab hidden during autoplay → paused, stays paused. | planned | |
| EC-11 | 687 | Reduced motion → no transitions; scrubber and autoplay work. | planned | |
| EC-12 | 688 | localStorage unavailable → works without persistence. | planned | |
| EC-13 | 689 | API unreachable → error state with "Try again". | planned | |
| EC-14 | 690 | Theme switched mid-playback → colours update, frame and play state kept. | planned | |
| EC-15 | 691 | Clipboard unavailable → select the text and show "Press Ctrl+C to copy". | planned | |
| EC-16 | 692 | Rapid → / ← presses → one frame per press; in-flight fly chips are removed; no stacked animations. | planned | |
| EC-17 | 693 | Reveal while the explainer plays → explainer stops; reveal runs; solution starts paused at frame 0. | planned | |
| EC-18 | 694 | view=solution link → Stage 2 directly, no reveal transition; slug remembered as revealed. | planned | |
| EC-19 | 695 | Hide solution while playing → playback stops; Stage 1 shows the explainer's last frame without autoplay. | planned | |
| EC-20 | 696 | Example changed in Stage 1, then revealed → Stage 2 opens on that example (and the other way round). | planned | |
| EC-21 | 697 | Problem without watchOut → three chapters, three markers. | planned | |
| EC-22 | 698 | Hint shown, solution revealed and hidden → the hint stays visible for the visit. | planned | |
| EC-23 | 699 | Custom input → no scenario strip, no names, narration still reads correctly (EN-10). | planned | |
| AC-1 | 703 | All 13 problems are published with every approach in §9, 3 examples with scenarios, and code in Python, Jav... | planned | |
| AC-2 | 704 | Every check in §7.6 passes, including tsc --strict on all TypeScript snippets and all three languages again... | planned | |
| AC-3 | 705 | Step-key consistency (EN-13–EN-15) holds for every approach. | planned | |
| AC-4 | 706 | The signature check (EN-26) passes for every problem with 2+ approaches. | planned | |
| AC-5 | 707 | Every screen passes axe (no serious/critical) in both themes and at 375px. | planned | |
| AC-6 | 708 | A fresh clone serves the catalogue on 8080 and /health returns {"status":"ok"} within 180 s. | planned | |
| AC-7 | 709 | No summary over 600 chars; disclaimer footer on every screen. | planned | |
| AC-8 | 710 | Every problem opens in Stage 1 with no solution code in the DOM; the reveal finishes within 500 ms and is i... | planned | |
| AC-9 | 711 | Two Sum matches the prototype (VS-60) at 1280px and 390px in both themes. | planned | |
| AC-10 | 712 | The About page's "How Stepwise was built" section links to the build documents (FR-44). | partial | Same as FR-44: links to SPEC.md, PLAN.md, DECISIONS.md and the prototype verified in e2e/about.spec.ts; the docs/auto/REPORT.md link appears only once that file exists (written at the end of the auto run) and the web image is rebuilt. |
| S-1 | 74 | Not found screen for unknown route or slug, "Back to all problems" | partial | web/src/pages/NotFound.tsx (exported, optional description for the Problem slice's unknown slugs): h1 "Not found", h2 "Problem not found", "Back to all problems" LinkButton → /. NotFound.test.tsx; e2e/about.spec.ts unknown route light + dark/375px axe clean, screenshot .harness/screenshots/not-found.png. Unknown slugs: reused by the Problem slice (not wired yet; /p/:slug is still a placeholder). |
| S-2 | 92 | Stage 1 layout: 40/60 columns >= 900px, one column below, sticky buttons < 640px | planned | |
| S-3 | 113 | Stage 2 layout: 60/40 columns, mobile collapse rules | planned | |
| S-4 | 231 | Element states table (9 states with non-colour cues) | partial | All 9 states rendered with non-colour cues in ArrayView (test.each over VISUAL_STATES), map rows and pair cells. No screen yet. |
| S-5 | 275 | Motion vocabulary table (13 motions with 1x durations) | partial | motion.ts + viz.css keyframes (enter/exit/rise/fill/value/connect/emphasize), move via transform transitions, fly/link/fold in EffectOverlay; durations from engine/timing. swap/stagger used by later primitives. Component tests only. |
| S-6 | 319 | Frame / Effect / ExplainerFrame types | planned | |
| S-7 | 365 | Typed, schema-validated state per primitive | planned | |
| S-8 | 397 | Custom input editors per type | planned | |
| S-9 | 422 | Pattern list with sortOrder, slug, name | delivered | content/patterns.json holds all 8 §8.1 patterns with sortOrder/slug/name; seeded (8 rows); /api/patterns lists those with problems |
| S-10 | 435 | Data model tables and constraints | delivered | migrations/002_content.sql: tables, CHECKs, unique/partial unique indexes, FKs; applied on the dev DB at startup |
| S-11 | 443 | Scenario type and field limits | delivered | src/content/schema.ts limits (title 40, story 140, names 12, mapping 2-4, narration 140, icon registry); rejection tests in test/content-seed.test.ts |
| S-12 | 462 | Content file layout content/ and web/src/viz/problems/ | partial | content/ layout validated and seeded; web/src/viz/problems/ is built by later slices |
| S-13 | 179 | API read-only, no auth, application/json; charset=utf-8 | delivered | GET/HEAD only (405 otherwise), no auth, application/json; charset=utf-8, seen on `tsx src/server.ts` against the dev Postgres + curl (2026-12-07) |
| S-14 | 672 | Served at stepwise.zilpelwar.com behind the host reverse proxy (live domain part of NFR-7) | planned | human deploy, PREFLIGHT P-2, D-018 |
