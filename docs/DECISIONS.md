# Decisions

Suspicious spec content: none found (`scripts/spec-scan.sh`: 3 hits, all benign: the leetcode.com URL in the
example JSON and in CT-8, and the `base64url` deep-link parameter in FR-49).

## D-001 UI layer: yes
Context: SPEC.md line 24 "Stepwise is a free, no-login web app", §3 Screens (lines 67-74).
Decision: the project has a UI. `docs/SCREENS.md` exists, `web/` is built with the harness frontend profile.

## D-002 Runtime profile
Context: NFR-8 (line 673) "API on port 3000, web on port 8080, `GET /health` → `200 {"status":"ok"}` within 180 seconds".
Decision: `harness.env` keeps APP_PORT=3000, WEB_PORT=8080, HEALTH_PATH=/health, HEALTH_BODY={"status":"ok"},
BOOT_TIMEOUT=180. SPEC_ID_PATTERN=`(FR|VS|EN|CT|NFR|EC|AC)-[0-9]+|P[0-9]{2}` (line 5), set by the human.

## D-003 Error shape follows the spec
Context: FR-57 (line 220) gives `404 {"error":"not_found","message":"Problem not found"}`; the harness default is
`{ "error": { "code", "message", "details" } }`.
Decision: every error uses the spec's flat shape `{ "error": "<snake_code>", "message": "..." }`.
Trade-off: no `details` array; the API has no request bodies, so there are no field errors to carry.

## D-004 No auth, no users
Context: §1.2 (line 44) "No accounts, no server-side user data". Decision: the harness auth, ownership and JWT
rules do not apply; no `@fastify/jwt`, no users table. Rate limiting, helmet and input validation still apply.

## D-005 Content files are the source of truth; the DB is a cache
Context: §8.4 (lines 459-481), CT-5. Decision: `content/` is copied into the app image; the seeder validates it with
zod (failing startup with "<file>: <field>: <reason>"), computes a sha256 over every file's path and bytes, and
re-seeds in one transaction only when that hash differs from `content_state.content_hash`. Removed problems are deleted.

## D-006 Tracers, explainers and custom input run in the browser
Context: §7 puts tracers in `web/src/viz/problems/<slug>/` (line 471). Decision: the API serves content only. The
web app imports the tracer chunk for the problem, runs it on the example or custom input, and validates custom
input client-side with the §9 limits and messages. Nothing user-supplied ever reaches the server (NFR-5).

## D-007 Extra per-problem module `inputs.ts`
Context: EN-13 and EN-22 need "200 seeded random valid inputs"; §7.5 needs validators. The file list (line 471) does
not name a home. Decision: `web/src/viz/problems/<slug>/inputs.ts` exports `limits`, `validate(input) →
{ ok } | { errors: Record<field, message> }` and `randomValid(seed) → input` (mulberry32 PRNG).

## D-008 Snippet tokenizer
Context: FR-59, EN-12. Decision: a small hand-written tokenizer in `src/content/tokenize.ts` for Python and
JS/TS (keywords per language, numbers, strings incl. template literals and f-strings as one `str` token, comments,
identifiers, punctuation, whitespace). Markers are matched only at the end of a line (`\s+#@\s*keys$` /
`\s+//@\s*keys$`). Collapsed blocks: lines between `#region helpers` / `#endregion` (`//#region` in JS/TS) go to
`helpers`; `definitions` likewise. Region marker lines are dropped.

## D-009 Methods and unknown routes
Decision: GET/HEAD only; other methods → 405 with `Allow`; unknown routes → 404 in the spec shape.

## D-010 Before seeding
Context: FR-56 "/health 200 once seeding is done". Decision: the server listens only after seeding, so in practice
nothing answers before; if a re-seed ever runs while listening, `/api/*` returns 503 `starting`.

## D-011 Malformed slug is 404, not 400
Context: FR-57 names one response for an unknown slug. A malformed slug cannot name a problem, so it gets the same
404 body. The slug pattern is still validated before SQL.

## D-012 Vite dev proxy keeps `/api`
Context: the scaffold template strips `/api` in the dev proxy; the spec puts routes under `/api` (line 179).
Decision: neither Vite nor nginx strips the prefix. Fastify registers routes under `/api`.

## D-013 JetBrains Mono added
Context: VS-2 requires JetBrains Mono 400/500 self-hosted. Decision: add `@fontsource/jetbrains-mono` to `web/`
(outside the harness stack table; required by the spec). Ligatures off via `font-variant-ligatures: none`.

## D-014 Scenario icons
Context: §8.3 `icon` is "one name from the Icon registry". Decision: scenario icons are semantic names registered in
`web/src/components/ui/Icon.tsx` and mapped to Line Awesome icons (the harness's one icon set). The content
validator rejects unknown icon names using a list exported from `content/icons.json` shared by API and web.

## D-015 Verifier image and `make verify`
Context: EN-23. Decision: `verifier/Dockerfile` FROM `python:3.12-slim` with Node 22 copied from `node:22-slim`
and TypeScript 5 installed globally. `verifier/run.py` runs each problem's `tests.json` against each `<approach>.py`;
`verifier/run.mjs` does the same for `.js` and for `.ts` after `tsc --strict`. Target `verify` lives in
`Makefile.local`. `make check` also runs it when Docker is available (`SKIP_VERIFY=1` skips).

## D-016 Engine checks run in Vitest
Context: EN-22, EN-25, EN-26, EN-13–EN-15. Decision: `web/src/viz/problems/<slug>/<slug>.test.ts` run the tracers
on the 3 examples and 200 seeded random inputs and assert reference equality, frame invariants, key-moment
presence and step-key consistency against the content snippets (read from `content/` at test time). One shared
helper `web/src/viz/engine/testing.ts` does the work; each problem's test is a few lines.

## D-017 Visual regression
Context: EN-27, VS-60, AC-9. Decision: Playwright `toHaveScreenshot` baselines committed under
`web/e2e/__screenshots__/` for the EN-27 frames, light and dark. AC-9 is checked by a Playwright spec that loads
`docs/design/prototype-two-sum.html` and the production Two Sum page at 1280×800 and 390×844 in both themes and
records the pixel-diff ratio of the visualization card; checks and threshold are set by D-024 and the human's
review of the screenshots is listed in REPORT.md.

## D-018 Deployment is out of the auto run
Context: NFR-7 names `stepwise.zilpelwar.com`. Decision: the build delivers `docker compose up --build`; DNS, TLS
and the reverse proxy are the human's (PREFLIGHT P-2). README lists the live URL as planned until deployed.
The live-domain part is its own audit row S-14 and stays a gap (not `delivered`) until the human deploys; the
live-URL part of CT-10 is noted on the CT-10 row the same way.

## D-019 CSP
Context: NFR-5. Decision: nginx sends `Content-Security-Policy: default-src 'self'; script-src 'self'
'sha256-<theme script hash>'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self';
frame-ancestors 'none'; base-uri 'none'; form-action 'none'`. Inline `style` attributes from React use CSSOM
(allowed); no `<style>` tags injected at runtime. The hash is computed at build time by a Vite plugin.

## D-020 Problem slugs and ordering
Decision: problem slugs equal LeetCode slugs (CT-8): two-sum, valid-parentheses, best-time-to-buy-and-sell-stock,
longest-substring-without-repeating-characters, search-in-rotated-sorted-array, reverse-linked-list,
invert-binary-tree, number-of-islands, course-schedule, climbing-stairs, longest-common-subsequence,
merge-intervals, top-k-frequent-elements. `sortOrder` within a pattern follows §8.1's listing order
(e.g. Arrays & Hashing: P01 = 1, P13 = 2).

## D-021 localStorage keys
FR-34/35/49/50/52 name `stepwise.speed`, `stepwise.lang`, `stepwise.viewed`, `stepwise.revealed`,
`stepwise.bookmarks`, `theme`. Two more are needed: `stepwise.lastOpened` (catalogue "Continue", line 71) and
`stepwise.explainerPlayed` (FR-16 "autoplay once per problem per browser"). Sets are stored as JSON arrays of slugs.
Every access goes through one `storage.ts` wrapper that swallows errors (FR-51, EC-12).

## D-022 List `pattern` field is the slug
Context: FR-54 (line 184) lists `pattern` without a type; the detail example (line 192) uses `{ slug, name }`.
Decision: the list returns the pattern slug string (compact, and the catalogue already has names from
`/api/patterns`); the detail returns `{ slug, name }` as shown.

## D-023 Frame interval per speed
Context: FR-29 (line 130) 1× = 900 ms per frame; VS-31 (line 292) scales durations 2× halves, 4× quarters,
0.5× × 1.6. Decision: one factor per speed applies to both the autoplay frame interval and every motion duration:
0.5× → ×1.6 (1440 ms), 1× → ×1 (900 ms), 2× → ×0.5 (450 ms), 4× → ×0.25 (225 ms). Key-moment hold = 2.5 × interval.

## D-024 Prototype match check (AC-9, VS-60) — product-owner, AUTO-DECISIONS D-1
Structural computed-style comparison of matched elements plus a pixelmatch diff of the viz card (threshold 0.1,
fail above ratio 0.05, `AC9_MAX_DIFF_RATIO`) at 1280×800 and 390×844, light and dark, reduced motion, on four
Example 1 states; prototype Google Fonts routed to the self-hosted files in the test only. AC-9 and VS-60 stay
`partial` until the human signs off the screenshots in `.harness/screenshots/ac9/`.

## D-025 Comparison bars — product-owner, AUTO-DECISIONS D-3
Different time complexity → compare each approach's own counter, label "Same answer, more work". Equal time
complexity (P06, P07, P08, P09, P11) → compare peak extra memory (call depth / queue / rows), label from §9 where
given (P06 "Same answer, more work", P11 "Same answer, less memory"), else computed "Same answer, more|less|same
memory". Bar labels "<approach> · <n> <unit>".

## D-026 Cache headers scope
FR-58 "Responses carry Cache-Control". Applied to every `/api/*` response including 304 and 404; 429, 500 and 503
send `no-store` so transient errors are not cached. ETag only on 200/304. `/health` is not cached.

## D-027 Catalogue primary action label
Line 71 says "Continue". The button text is exactly "Continue"; the last problem's title shows as muted text next to
it, so the label matches the spec and the target is still visible.

## D-028 Scenario names — product-owner, AUTO-DECISIONS D-2
`names` only where the spec gives them: an explicit list, a story that names the elements one to one, or a
truncated list that authors complete. P07 Ex1: CEO, Ops, Tech, Supply, Support, Web, Data. P06 Ex1 Typed, Bolded,
Moved, Deleted; Ex2 Home, Office. P09 Ex1 Intro, Data Struct, Databases, Sys Design; Ex2 Compile, Link, Package.
The validator checks names length = element count and ≤ 12 chars.

## D-029 NFR-1 measurement — product-owner, AUTO-DECISIONS D-4
Playwright + CDP (CPU ×4, 150 ms / 1.6 Mbps / 750 kbps, 390×844 DPR 3, cold cache) against the compose build;
performance marks `catalogue:interactive`, `problem:api-response`, `problem:first-frame`; medians of 5 runs
(< 2000 ms, < 1500 ms); rAF sampling at max input (median ≤ 17.5 ms, p95 ≤ 25 ms, ≤ 5% over 25 ms, after an idle
calibration); a Vite manifest check that each problem is its own lazy chunk. The timing parts stay `partial`
(emulated, not a real phone); the code-split part can be `delivered`.

## D-030 Content API details (S03)
- Hashes cover normalized content plus pattern name plus `CONTENT_FORMAT_VERSION`, so a tokenizer change re-seeds and changes ETags.
- Problem `constraints` are LeetCode-style problem constraints (from the prototype); §9 "Limits" are custom-input limits enforced in the web app.
- Python snippets use `List[int]` without an import (LeetCode style); runners prepend `from typing import *`.
- The validator also requires: identical step-key sets across languages, all 3 examples present in tests.json, the tests.json function declared in every file, no unexpected files, `io` types from a fixed enum, object-form names keyed by input values.
- Catalog reads run in one REPEATABLE READ read-only transaction so ETag and body come from one snapshot.
- `/api/problems/*` with extra segments → the same 404 body.

## D-031 Verifier wiring (amends D-015)
TypeScript is pinned (5.9.3) in `verifier/package.json`. `verifier/run-local.sh` runs the same runners on the host; `make verify` uses the image when it builds, else run-local (`VERIFY_LOCAL=1` forces it). `scripts/check.sh` cannot be edited in auto mode, so `test/verifier.test.ts` runs run-local on the real `content/` inside `npm test`: `make check` therefore covers EN-23. Snippets using `any` fail (EN-16). Integers compare exactly; `anyOrder` ignores order at every level.

## D-032 Engine contracts (S04)
`panelKinds` maps panel id → kind; tracer signature `trace(input, { names? })`; manual navigation pauses autoplay (as in the prototype); key-moment/scrub/jump/Replay render without animation; `reached-end` fires on arriving at the last frame and the UI marks viewed only for the default approach; Stage 1 speed fixed at 1×; `fly` 400 ms, `link` 700 ms including a 400 ms delay. Every trace, including random inputs, must have ≥ 1 key moment (EN-25).

## D-033 Catalogue details (S07)
Search matches a title substring or the exact LeetCode number (optional `#`). URL values: `difficulty=easy|medium|hard`, `status=not-viewed|viewed|bookmarked`; "All" is omitted. Section counts show visible rows; empty sections hide. Difficulty dots: easy success, medium accent, hard danger, always with text. "N of M viewed" uses the API count. Pressed bookmark = accent-soft fill + border (no filled Line Awesome bookmark). Filters sit on one row from 1280px; they wrap at 1024px and below.

## D-034 Primitives styling (S06)
Visualization styling is one CSS file (`web/src/viz/primitives/viz.css`) using only design tokens (`--ds-*` plus project tokens `--viz-slate15`, `--viz-on-accent` added to `web/src/styles/tokens.css`), because the prototype's absolute geometry and pseudo-elements don't map to Tailwind utilities. Compact breakpoint 640px, values 15px there (spec over prototype). A `link` stays drawn while the frame's effects contain it. `VizStage` needs a `frameKey` that changes with example, approach and frame.

## D-035 Problem module contract (S08)
`web/src/viz/problems/types.ts` defines `ProblemModule` (slug, explainer, explainerLayout, approaches key → {trace,
panelKinds, effectKinds, counterLabel, layout}, inputs {limits, validate, randomValid}, reference, leadPanel,
orderInsensitive, resultDetails). Layouts are plain data the page maps onto `VizStage`. Explainer frames may carry
`goal` and `enter` (ProblemExplainerFrame). Explainer arcs live inside the lead array panel state. A `link` that
must stay drawn is repeated on later frames. `web/src/viz/problems/index.ts` is a lazy import map (one chunk per
problem, NFR-1). Two Sum's validation messages: §9 text for the pair rule; others from the prototype.

## D-036 About build links (S09)
Links are `${VITE_REPO_URL}/blob/main/<path>`; unset, empty or non-http(s) → file names only. compose passes
`VITE_REPO_URL` (default https://github.com/azilpelwar/stepwise; set empty to disable). `VITE_HAS_REPORT` is
computed in vite.config.ts from `docs/auto/REPORT.md`, which compose passes as an extra build context.

## D-037 Problem screen details (S10)
Header band is custom (prototype markup), not PageShell; styling in `web/src/problem/problem.css` with tokens only.
"Problems" stays the active nav item on `/p/`. Shortcuts stay live during reveal (250 ms busy guard). Hide moves
focus to "Reveal solution". Example cards play when clicked, also under reduced motion (instant transitions). A
`frame` parameter disables explainer autoplay. URLs with parameters are normalized once on open (replace); the
address bar never carries `frame`. Decoded `in` keeps only `io.inputs` names. ←/→/Home/End are left to the browser
inside scroll regions (`.sw-pre`, `[role=region][tabindex]`). Reveal animations are timed from the click event so
the whole transition ends by 500 ms. The success `link` shows only on the key-moment frame (supersedes the D-034
note); result card and need row sit above the overlay. The page supplies `watchOut` for custom input (EC-21 kept).
AppShell publishes `--app-nav-h` for fixed mobile bars. The custom-input "Run" is a secondary button.

## D-038 Red-team fixes (S11, docs/REDTEAM.md)
`TRUST_PROXY` (default `loopback,linklocal,uniquelocal`): X-Forwarded-For is trusted only from private/loopback
peers, so a direct client can't pick its rate-limit key. Malformed percent-encoding in a slug → the FR-57 404.
`return503OnClosing: false` so requests during shutdown still get the API's shapes. CSP is generated at build
time (theme-script hash) and included by nginx; adds `object-src 'none'`. Fonts are never inlined as `data:`. zod
runs `jitless` (no `new Function` under CSP). nginx 414 falls back to the SPA so an oversized `in=` shows the FR-49
notice. Accepted risks: A-1 nginx 400 on `/p/..%2F..`, A-2 private-network clients choose their key, A-3 per-instance limiter.

## D-039 Batch 1 problem decisions (P02, P03, P05, P06, P10)
- P05: §9 gives linear-scan and binary-search the same panel and counter, which fails VS-41. Binary search adds a
  `half` row (kind `need`) showing each comparison; the shared "cells read" counter keeps the bars comparable.
  The code checks the right half first so the examples reach `right-sorted` (EN-14). ArrayView gained `runs`.
- P03: "No profit: return 0" key moment only when a trace would otherwise have none (EN-25). EN-21 messages follow
  Two Sum's wording (§9 gives none).
- P10: base case `k ≤ 2 → k`; memo stores base cases; recursion and memo compare calls vs steps filled with
  "Same answer, more work" (§9 text wins over D-025's memory rule); recursion/memo are exempt from the `stairs`
  lead panel (`leadPanelExempt`). n=1 key moment "One step: nothing to fill". Recursion-tree nodes are 28px and
  scale to fit (VS-55 wins over VS-51's 40px at n=8's 41 calls).
- P06: recursive vs iterative compares call depth ("Recursive · N calls deep" / "Iterative · 1 call deep").
- P02: "characters scanned" counts each character once per pass; on "((" both approaches really do equal work,
  but the label stays "Same answer, more work" (FR-23 allows only that label for time).
- Range-band labels get their own lane between pointer tags and cells, reserved for the whole frame sequence.
- Problem header: two rows (title + chips; stage tabs left, approach switch + actions right); icons only on phones.

## D-040 Batch 2 problem decisions (P04, P07, P11, P12, P13) and counter title
- Counter title: VizCard passes the generic title "operations"; the approach's `counterLabel` says what is counted
  (VS-27 lists the label examples). The old default "comparisons" was wrong outside Two Sum.
- P04: §9 gives both approaches the same panels and counter (VS-41), so window-jump adds a `jump` row (kind `need`).
  "Pointer moves" counts every move of `right` plus each step (set) or jump of `left`. Example 2 ties 8 vs 8; the
  §9 label "Same answer, more work" stays (as P02) and the narration says jumping saves nothing on that input.
  EN-21 messages (§9 gives none): "Use only lowercase letters a to z." / "Use at most 12 characters."
- P07: lead panel `tree`, node ids are level-order indices. BFS compares peak queue size against recursive peak call
  depth, which counts the null-child call (height + 1). New rule rejects values with no parent node. §9's Examples 2
  and 3 are LeetCode's values (CT-6 conflict); kept because §9 is the source for example values.
- P11: problem-scoped kinds `lcs-strings` (two StringViews with pairing lines; found lines have end dots and a
  heavier stroke) and `lcs-table` (DPTableView zoomed to fit, down to 0.7 on phones; wider tables scroll, VS-55).
  dp-table code backtracks to build `common` (§9 `backtrack` step). two-row compares peak cells kept.
- P12: both approaches are O(n log n), so D-025's memory rule applies: entries stored (events + merged vs merged).
  event-count keeps the span being built in `open`; it joins `merged` only when `active` returns to 0.
- P13: "heap operations" counts pushes, pops and sift swaps. (count, value) pairs are unique, so Python heapq and the
  JS/TS MinHeap give identical arrays. BucketView is explainer-capable (equal values stacked in columns).
- Shared views: ArrayView shrinks cells to fit on desktop like StringView; StringView gets a range-label lane;
  pointer tags on neighbouring cells that would touch stack onto the next row (`primitives/pointerTags.ts`);
  `.viz-vars dd` is `position: relative` so the hidden "(changed)" note can't widen the page; e2e checks every
  frame of every approach for horizontal overflow at 1024 and 375.

## D-041 Batch 3 problem decisions (P08, P09) and red-team review fixes
- P08: `grid` is a list of row strings, as §9 writes the examples (`["11000", …]`); the bodies only index
  `grid[r][c]`, so they also run on LeetCode's char grid (small EN-16 departure). Rows are immutable, so the code
  marks a separate `seen` table. Pointer tags read `(r, c)`. Off-map calls return on an unmarked line: no frame and
  not counted in the depth bar. Bars: "Depth-first · N calls deep" vs "Breadth-first · N cells queued at most".
  Key moments "Island sealed" (last frame of each flood) and "No land at all". One-island watch-out keeps both
  cells found and labels the link "corner only". EN-21 messages written in Two Sum's style (§9 gives none).
- P09: `canFinish(numCourses, prerequisites)`, names keyed by course number (D-028). Kahn compares peak queue size
  with DFS peak call depth (both O(n+m), D-025 memory rule). Kahn's leftover edges include edges behind the cycle,
  described as "blocked edges" (graph schema `rejectedAs`); hypothetical edges read "if added a → b".
  dfs-cycle code uses `ok = visit(course)` and one `return ok` so exactly one line carries each step marker.
  GraphView layout depends only on node order and real edges, so nodes never move between frames.
- Shared: CallStackView shows at most 8 rows (top 7 + "+k more calls below"); depth still counts all frames.
  List values show strings quoted. Complexity table stacks per approach below 640px. Prettier applied repo-wide.
- Red-team 🔴 review of 0a614f0: nginx overwrites X-Forwarded-For with `$remote_addr`; compose pins web to
  172.30.240.10 and sets TRUST_PROXY to it; digit-only TRUST_PROXY is a hop count. Malformed or over-long paths
  are rewritten (`rewriteUrl`) to a sentinel so they pass helmet, rate limit and caching: a bad URL outside
  /api/problems/ is now 404, not 400. Unknown routes are rate limited. Other framework errors are 500 `internal`.

## D-042 Visual regression, AC-9 and NFR-1 (S24)
- EN-27 runs as a `visual` Playwright project (~1 min); 188 baselines at 1280 in `web/e2e/__screenshots__/linux/`.
  Superseded by D-051: it runs only in the pinned Playwright image (`make visual`, CI), not inside `make check`.
- D-024 amendment: 0.05 stays the bar for `delivered`. Per-case ceilings in ac9-prototype.spec.ts (0.016 at 1280,
  0.023 at 390 Stage 1, 0.073 at 390 Stage 2) are regression guards only. Measured: 1280 0.004–0.011, 390 Stage 1
  0.018, 390 Stage 2 0.062–0.068. The 390 Stage 2 gap is the fixed one-row player bar VS-61 requires versus the
  prototype's in-card wrapped player (~90% of differing pixels). Nothing is masked. AC-9/VS-60 stay `partial`
  until the human signs off `.harness/screenshots/ac9/`.
- Card spacing aligned to the prototype (line-height 1.6, 20px tags, empty output slot gap, 18px bar space).
- D-029 amendment: NFR-1 timings run in `make perf` (~7 min, outside the gate) on a production build served by
  `vite preview` (gzips like nginx), not the compose build, to avoid rebuilding images under B-1. Results: catalogue
  interactive 1773 ms (budget 2000), problem first frame 432–569 ms (1500), worst median frame 16.7 ms. The
  per-problem chunk check runs in `make check`.
- AC-8 reveal timer (problem-player e2e) starts once "Reveal solution" is visible, so it measures the reveal, not
  the lazy ProblemView download. Limit unchanged (500 ms).
- ProblemView and About are lazy routes; a failed chunk load shows an in-shell error with "Reload".
- VS-55: only Array, String, Grid, PairGrid and DPTable views may scroll under 640px (`data-may-scroll`); list,
  queue, bucket and recursion tree zoom to fit (RecursionTree floor 0.55 at all widths).

## D-043 Edge cases and security audit (S25, S26)
- API paths are not normalised: a trailing or double slash (`/api/problems/two-sum/`) is the FR-57 404.
- FR-54 lists are plain arrays (13 items), so `limit`/`offset` are ignored: the spec overrides the harness
  pagination rule.
- D-026 stands: 429 and 500 carry `Cache-Control: no-store`, a deliberate departure from FR-58's literal text
  (caching an error would serve it to other visitors). Flagged for the human in the release review.
- EC-21 (missing watchOut) cannot occur on published content. When watchOut is null, each explainer adds one real
  frame from its own §9 script so it keeps 6 or more frames; there is no generic padding. Audit row `fixture-only`.
- EC-9's 2,000-frame guard is unreachable within §9 limits (max input plus 300 random inputs per problem stay
  under it); row stays `partial`.
- Security headers: nginx sets CSP, X-Frame-Options DENY, nosniff and Referrer-Policy at server level and in every
  location (proxied locations hide helmet's copies), so nginx's own 400/413/502 pages carry them. helmet's CSP
  matches nginx's (no 'unsafe-inline', frame-ancestors 'none'). Verified once per header on the rebuilt compose
  stack. Query strings stay in request logs (no secret query params). HSTS left on (ignored over plain HTTP).
- FitToWidth re-measures in a layout effect on every commit, so a growing panel never overflows for one frame.

## D-044 Load test (S27)
- SPEC.md sets no API latency target, so the harness default applies: p95 < 500 ms, errors < 1%. Final run:
  289 req/s, p95 383 ms, p99 430 ms, 0% errors, 13,826 integrity checks all passing (threshold rate==1).
- k6 is one client address, so only the bench overlay (`load/docker-compose.bench.yml`) raises `RATE_LIMIT_MAX`;
  production keeps 300/min. The limiter stays on during the bench.
- A per-version serialized-body cache (p95 191 → 2.5 ms at 500 req/s) was measured and not applied: current numbers
  meet the target with ~2.5x headroom, it would add in-memory state (correctness.md) and change a tested read path.
- No `src/` change in this step; it is checkpointed together with S28 to avoid a redundant full-suite run.

## D-045 Final red team (S28)
- RT-9: `/health` has its own per-client rate-limit bucket (`groupId: 'health'`, same size), so a client that used
  up its `/api` budget, or every visitor behind one proxy, cannot take health checks down. Still limited.
- Host reverse proxy (NFR-7): nginx trusts X-Forwarded-For only from `HOST_PROXY_CIDR` (envsubst template,
  default `172.30.240.1/32`, the compose gateway where a proxy on the Docker host appears) and still sends the API
  one trusted `$remote_addr`. Deployment requirement: port 8080 must be reachable only through the host proxy
  (firewall or loopback publish); otherwise host processes, or every client under rootless/userland-proxy Docker,
  could forge the header. `127.0.0.1/32` trusts no one and brings back one shared bucket. Flagged for the human.
- `large_client_header_buffers 4 12k`: over-long slugs up to ~12 KB reach the app and get the FR-57 JSON 404;
  only longer URLs get nginx's 414 HTML (A-5).
- The boot probe runs on a separate compose project (`stepwise-rt`) so `down -v` never wipes the dev/test database.
- Accepted risks for the human: A-1 traversal deep links get nginx's 400; A-3 in-memory limiter (per instance);
  A-4 B-1 docker build in this sandbox; A-5 >12 KB URLs; A-6 405 responses are cacheable like 404.

## D-046 Final fixes and docs (S29, S30)
- VS-30: every viz transition uses `--viz-ease`. VS-34: no layout-property transitions; moves use FLIP transforms
  (`primitives/flip.ts`). VS-51: values 15px under 640px (spec over prototype, as D-034 intended).
- FR-44: the About page links docs/auto/REPORT.md only when it exists at build time (SPEC "when it exists").
- Per the human (2026-12-07): S27–S30 were not checkpointed one by one; the full suite and screenshots run once, in
  the final checkpoint.

## D-047 Slower Stage 1 explainer (CR-1)
- Context: the human (2026-12-07) found the "See the problem" animation too fast. It autoplayed at the Stage 2 1×
  pace, 900 ms per frame, while each frame carries a narration sentence of up to 140 characters (EN-25). FR-16 sets
  no Stage 1 pace; FR-29's 900 ms is the Stage 2 speed menu, which Stage 1 does not have.
- Decision: Stage 1 autoplay holds each frame for `max(2400 ms, 1200 ms + 220 ms × words in its narration)`
  (`explainerHoldMs` in `web/src/viz/engine/timing.ts`), and explainer motions run at the 0.5× durations (×1.6).
  A 10-word frame stays up 3.4 s; the longest (~22 words) about 6 s. Stage 2 timing is unchanged.
- Trade-off: a full explainer now takes roughly 30–60 s instead of 10–18 s. Manual stepping is unaffected.

## D-048 "How Stepwise was built" removed from About (CR-2)
- Context: the human (2026-12-07) asked to remove the "How Stepwise was built" section from the app.
- Decision: the section, its build-link code (`web/src/lib/buildLinks.ts`), the `VITE_REPO_URL` / `VITE_HAS_REPORT`
  build config and the `autodocs` Docker build context are removed. FR-44 and AC-10 are dropped from scope
  (SPEC-AUDIT `deferred`, accepted by the human). The README keeps its own "How it was built" section.
- Trade-off: the build documents are only reachable from the repository, not from the app.

## D-049 Primary hover colour (CR-3)
- Context: the human (2026-12-07) found "Reveal solution" turned grey with unreadable white text on hover in light
  mode. Cause: `.sw-btn:hover:not(:disabled)` (canvas fill) out-ranks `.sw-btn.sw-pri` in specificity, so every
  primary `.sw-btn` lost its accent fill on hover; the Stage 1/2 Play button (`.sw-pb.sw-play` vs `.sw-pb:hover`)
  had the same bug. A pressed `.sw-btn` (Bookmark) also lost its accent-soft fill on hover.
- Decision: new token `--ds-accent-hover: #1d4ed8` (Tailwind `ds-accent-hover`); every primary fill (sw-pri,
  sw-play, kit `Button`/`LinkButton` primary) darkens to it on hover instead of `opacity: 0.9`. White on #1d4ed8 is
  6.7:1 in both themes. Pressed buttons keep their accent-soft fill and darken to `accent-soft-strong` on hover.
- Trade-off: one extra token beyond the harness design set.

## D-050 Brand links home; "Continue" labelled (CR-4)
- Context: the human (2026-12-07) asked for the top-left "Stepwise" brand to go to the home page, and asked what
  the catalogue header's "<problem title> · Continue" was while the readout said "0 of 13 viewed". It is the
  spec's "Continue (last opened problem)" (§5 screens table, D-027): `stepwise.lastOpened` is set as soon as a
  problem page opens, while "viewed" (FR-35) needs the default approach to reach its last frame in Stage 2. So
  opening a problem without finishing it shows Continue with 0 viewed, which is correct but was unlabelled.
- Decision: the brand (mark + name) is a link to `/` named "Stepwise home" (AppShell `renderBrand`). The Continue
  hint now reads "Last opened: <title>"; the behaviour stays as the spec defines it (last opened, not last viewed).
- Trade-off: none beyond a slightly longer header hint.

## D-051 CI: pinned Playwright image, sharded e2e, no duplicate runs
- Context: CI took 21–25 min per run and was red on main. 24 of 26 EN-27 screenshot tests failed by 2–3% of pixels
  (one by 21 px of height) because the baselines were made in the cloud build sandbox, with another Chromium build (that
  sandbox ships build 1243; the GitHub runner installs 1255 for Playwright 1.65.2) and other system libraries. Glyph
  edges and sub-pixel text positions moved; nothing in the app had changed. The time went to the functional e2e
  (214 tests, one at a time for the timing assertions: ~16 min), then the visual project (~3 min), then retries of
  the 24 screenshot failures, all inside one `make check` job. Five merges to main in one minute started five full
  runs, each repeating what its pull request had already run.
- Decision: e2e runs in `mcr.microsoft.com/playwright:v1.65.2-noble` (`docker-compose.e2e.yml`, Postgres on tmpfs
  beside it), in CI and for `make visual` on a laptop, so a baseline is made with the same browser build and fonts it
  is checked with. Baselines were regenerated in that image. CI has one `check` job (`make check` with
  `SKIP_E2E=1`), five e2e jobs in parallel (functional e2e in 4 jobs of about equal run time, picked by
  `E2E_GROUP` in playwright.config.ts because `--shard` splits by test count; one test at a time within each, so the
  timing assertions keep a quiet machine; the visual project alone with 3 workers), and the secret scan. The
  `chromium` project is `fullyParallel` so a shard can split one spec file; the `visual` project no longer depends
  on `chromium` and has no retries (a screenshot mismatch repeats). CI runs on pull requests and on demand, not again
  on the merge to main; a new push cancels the run it replaces. `make check` on the host no longer runs the
  `visual` project (its baselines are valid only in the image).
- Trade-off: the image is ~2 GB to pull per e2e job (~30 s), and its tag must move with `@playwright/test` (a
  mismatch stops with "Executable doesn't exist"). Main is only as tested as the pull request that merged into it:
  a pull request that is behind main is not re-tested after the merge (GitHub's "require branches to be up to date"
  setting closes that). Billed minutes stay about the same; wall time drops.

## D-052 Original example and test inputs (CR-5.1, CR-5.2)
- Context: CT-6 says examples and tests are never LeetCode's example values. Four examples were LeetCode's own or one
  element off, and the sweep (every example and `tests.json` case of all 13 problems, plus the custom inputs typed by
  the e2e and unit tests, against the examples on each problem's leetcode.com page) found more. Compared from the
  published problem statements as of 2026-12-08; "one element off" = one array element, interval, pair, cell or
  character added, removed or changed.
- Found and replaced (old → new, same idea):

  | Problem | Where | Was | LeetCode match | Now |
  |---|---|---|---|---|
  | invert-binary-tree | Example 2 + tests | `[2,1,3]` | 226 Example 2, identical | `[6,4,9]` → `[6,9,4]` (same 3-node shape) |
  | course-schedule | Example 1 + tests | `4, [[1,0],[2,0],[3,1],[3,2]]` | 210 Example 2, identical | `4, [[1,0],[3,0],[2,1],[2,3]]` (diamond: Intro 0 → Data Struct 1 and Databases 3 → Sys Design 2) |
  | course-schedule | tests | `2, [[1,0],[0,1]]` | 207 Example 2, identical | `3, [[2,1],[1,2]]` → false (2-cycle, one free course) |
  | course-schedule | tests | `6, [[1,0],[2,0],[3,1],[3,2],[5,4]]` | 210 Example 2 plus one pair | `6, [[1,0],[3,0],[2,1],[2,3],[4,5]]` |
  | number-of-islands | Example 1 + tests | `["11000","11010","00100","00011"]` | 200 Example 2, one cell off | `["11001","10000","00010","01100"]` → 4 (an L-island of 3, a lone cell, a rock touching land only at a corner, a pair) |
  | valid-parentheses | Example 2, watch-outs + tests | `"([)]"` | 20 Example 5, identical | `"[{]}"` (interleaved: `]` arrives while `{` is open) |
  | reverse-linked-list | Example 1 + tests | `[1,2,3,4]` | 206 Example 1 minus one node | `[14,27,31,48]` |
  | longest-common-subsequence | Edge example + tests | `"abc","xyz"` | 1143 Example 3 (`"abc","def"`): text1 identical | `"kiwi","plum"` → 0 |
  | merge-intervals | Example 2 + tests | `[[2,4],[4,7]]` | 56 Example 3 (`[[4,7],[1,4]]`): one interval off | `[[3,6],[6,9]]` → `[[3,9]]` (back-to-back bookings, day 6) |
  | merge-intervals | tests | `[[5,7],[1,3],[2,6]]` | 56 Example 1's first two intervals plus one | `[[5,7],[1,2],[2,6]]` → `[[1,7]]` |
  | e2e / unit custom inputs | problems-smoke, problem.spec, Problem.test, redteam ui probe, the `int[]` placeholder | Two Sum `[2,7,11,15], 9`; Stock `[7,1,5,3,6,4]`; Rotated `[4,5,6,7,0,1,2], 0`; `"pwwkew"`; `[4,2,7,1,3]`; `"abcde","ace"`; Top K `[1,1,1,2,2,3], 2` | each problem's Example 1, identical or one node off | `[5,9,14,20], 23`; `[6,2,8,4,9,3]`; `[6,8,9,1,3,4], 1`; `"qrrstq"`; `[8,3,9,1,5]`; `"stone","tune"`; `[6,6,6,4,4,9], 2`; placeholder `3, 8, 11, 5` |

- Left unchanged as trivial edges (CR-5 says so): `[]` / `""` inputs, `numCourses = 1, []` (210 Example 3), single
  elements such as top-k `[5], k=1` (347 Example 2 is `[1], k=1`), `n = 1`.
- Unit-test fixtures that copied the old examples (number-of-islands, course-schedule, reverse-linked-list,
  merge-intervals, grid primitive) now use the new ones; their expected frames were re-derived from the traces and checked by hand (same
  step sequences, new cells and names). The S26 watch-out output hashes in edge-cases.test.ts were re-taken for the
  seven problems whose examples changed.
- SPEC.md §9 still prints the old values for these examples (lines 511, 562, 576, 588, 601, 630, and the P02 watch-out
  at 506). SPEC.md is left as written; CR-5 supersedes those values, and `content/` is the source of truth for them.
- Trade-off: the comparison is by hand against the statements as published today; LeetCode can add examples later.

## D-053 Player help panel; About build note, credits and footer (CR-5.3 to CR-5.6)
- The "?" is a 24px round button after the step count, inside the readout (`.sw-read`), with a −4px vertical margin
  so the player bar keeps its height (VS-61 fixed phone bar, AC-9 card height). It opens the kit `Dialog` (new
  `size="lg"`: max-w-2xl, body scrolls in a focusable region) titled "Player help" with the FR-24..FR-28 shortcut
  table and the §6.1 legend, moved unchanged from About (`web/src/problem/PlayerHelp.tsx`). Keys pressed inside any
  dialog no longer reach the player (`keyToAction`), so ←/→ in the panel don't step the animation behind it.
- About keeps one line under "How a problem works" pointing to the panel. FR-43 lists the shortcuts table and legend
  as About sections; CR-5.6 moves them, so FR-43 is delivered as amended by CR-5.
- "How Stepwise was built" is back (CR-5.3 supersedes CR-2/D-048) as two sentences naming Ankur Zilpelwar, with a
  link to `https://github.com/azilpelwar/stepwise` (`REPO_URL` in `web/src/components/nav.ts`). That repository is
  private today, so the link shows GitHub's 404 to visitors until it is made public. FR-44's 3–5 sentences and
  build-document links stay deferred by the human's choice.
- Credits opens with "Not affiliated with LeetCode." on its own line. The footer keeps the FR-2 sentence word for word
  and adds "More apps by Ankur Zilpelwar: zilpelwar.com" (link). Links inside text are always underlined (axe
  `link-in-text-block`).

## D-054 Production ports and the host proxy (CR-5.7, CR-5.8)
- `docker-compose.prod.yml` (used only on the host, with the base file) publishes nginx as `127.0.0.1:8080:80` and
  removes the API's `3000:3000`. Docker's published ports bypass ufw, so a firewall rule alone would leave
  `0.0.0.0:8080` open; a loopback bind closes it. A fresh clone still starts with plain `docker compose up`.
- `HOST_PROXY_CIDR=172.30.240.1/32` (the default): a host proxy connecting to `127.0.0.1:8080` reaches nginx from the
  compose gateway. Checked in this sandbox with the override and stock nginx images (2026-12-08): `docker compose ps`
  shows `127.0.0.1:8080->80/tcp` and no 3000; `curl http://127.0.0.1:8080/` → 200 and nginx logged peer
  `172.30.240.1`; the host's own non-loopback address on 8080 and 3000 → connection refused (with the base file
  alone, 8080 on that address → 200).
- CI job `fresh-clone` runs `make fresh-clone` on `ubuntu-latest` and checks the override's published ports with
  `docker compose config`. It cannot see the real host: DNS, TLS, the proxy and the firewall are checked by hand
  (`docs/DEPLOY.md` step 5).

## D-055 Live site on GitHub Pages (S-14, NFR-7)
Context: S-14 asks for the app at stepwise.zilpelwar.com. The product is a free portfolio piece with no revenue; the
owner chose GitHub Pages ($0, no server to run) over a free Oracle VM (idle instances can be reclaimed) and a paid VPS
(2026-12-11). The API is read-only: three GET routes over the files in `content/`.
Decision: `.github/workflows/pages.yml` runs on every merge to `main` and on demand. It starts the real stack with
`docker compose up --build`, builds the web app with `VITE_STATIC_API=1`, saves the API's answers with
`deploy/pages-snapshot.mjs` as `/api/patterns.json`, `/api/problems.json` and `/api/problems/<slug>.json`, and
publishes `web/dist` with `actions/deploy-pages`. In that build `apiUrl()` adds `.json`; the Docker and dev builds are
unchanged. `web/vite-csp.ts` puts the D-019 policy in a `<meta>` tag (minus `frame-ancestors`, which browsers ignore
in a meta policy) and writes `404.html` = `index.html` for deep links. The workflow skips itself while the repository
is private. DNS: Cloudflare CNAME `stepwise` → `azilpelwar.github.io`, DNS only, so GitHub issues the certificate.
Trade-off: the live site has no running API, so NFR-5's headers and the rate limit exist only on the Docker stack;
the site can be framed; deep links answer 404 with the app. `docker compose up` remains the way to run the full
product, and `docs/DEPLOY.md` keeps the self-hosting steps.

## D-056 Theme always follows the OS; no manual toggle (changes FR-52)
Context: FR-52 said the theme follows the OS until the user picks one, and the pick persists in `theme`. The owner
asked (2026-12-11) for the theme to follow the system setting only, with no manual choice.
Decision: the pre-paint script in `web/index.html` sets `data-theme` from `prefers-color-scheme` and removes any old
`theme` key from localStorage. `followSystemTheme()` (`web/src/design/tokens.ts`, called once in `main.tsx`) listens
for OS changes and updates `data-theme` live, firing `themechange` so the visualization redraws (EC-14). The
`ThemeToggle` button and the `theme` storage key are gone from the app (the harness design kit copy is untouched).
Trade-off: a visitor who wants the other theme must change their OS setting. Tests force a theme with Playwright's
`emulateMedia({ colorScheme })` instead of localStorage.

## D-057 Short, permanent problem ids in URLs: /p/<id>
Context: problem pages lived at `/p/<LeetCode slug>` (e.g. `/p/longest-substring-without-repeating-characters`). The
owner asked (2026-12-11) for a short id per problem in the URL, and for that id never to change when problems are
added, re-ordered, edited or the app is deployed somewhere else.
Decision: each problem's id is written in its `content/problems/<slug>/meta.json` (`"id"`), never derived from
order, the database or the host. The 13 problems got 1-13 once, in the catalogue order of 2026-12-11; a new problem
takes the next unused number. `content/problem-ids.json` is an append-only ledger of every id ever assigned: the
loader (so startup and tests) fails when an id is duplicated, changes for a problem, is missing from the ledger, or
was assigned to another problem (deleted ones included). Slugs must contain a letter, so an all-digit ref is always
an id. Stepwise numbers, not LeetCode numbers: they stay short and dense (LeetCode would give `/p/1143`) and do not
read as LeetCode's numbering. The DB stores it as `problems.public_id` (migration 003; the identity `id` column is
internal and can change on a re-seed). The API adds `id` to both catalogue shapes and serves
`GET /api/problems/:ref` by id or slug. The web links to `/p/<id>`; an old `/p/<slug>` link loads the problem and
replaces the address with `/p/<id>`, keeping the query string. The Pages snapshot saves both `<id>.json` and
`<slug>.json`. Bookmarks, viewed and revealed marks in localStorage stay keyed by slug, so nobody loses them.
Trade-off: two URLs reach each problem (one redirects); a new problem needs one extra line in the ledger.
