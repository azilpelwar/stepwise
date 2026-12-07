# Design reference

[`prototype-two-sum.html`](prototype-two-sum.html) is the approved look and feel for Stepwise (SPEC.md §10,
VS-60). It was provided with the spec as one self-contained page for Two Sum (#1). It is not built or served by the
app; open it in a browser to see it. This file records what the prototype decided and why, and where the production
app deviates from it.

## What the prototype decided

| Decision | What it looks like | Why |
|---|---|---|
| **Two stages** | Stage 1 "Understand the problem": problem card (summary, IO rows, constraints, three example cards) on the left, the explainer on the right, and a locked solution card with a code-shaped skeleton, "Show a hint" and "Reveal solution". Stage 2 "Solution": the problem collapses into a one-line problem bar, the visualization card moves to the wide left column (3fr) and the code, Variables and Input panels sit on the right (2fr) | A learner should understand what is asked before seeing any solution (SPEC goal 1). The two columns swap emphasis on reveal: "a lab bench: the problem on the left, the running experiment on the right, then the code beside the run" (the prototype's own design note) |
| **Explainer shows what, never how** | Stage 1 animates only the inputs, the goal badge and the answer: cells stagger in with names, "? + ? = 13", the pair turns `found` with an "8 + 5 = 13" arc, then a "same position" self-loop for the rule that is easy to miss | Keeps the solution hidden while still making the question concrete (FR-14, FR-15) |
| **A signature animation per approach** | Brute force, "every pair, visibly": `i`/`j` pointers, an arc labelled with the sum, and a pair grid that fills one cell per check. Hash map, "remember, then look up in one jump": a need row (`need = 13 − 5 =` with a probe chip) that `fly`s to the seen map, a `link` from the hit row back to its partner cell | Two approaches of one problem never share a motion story, so the difference in work is something you watch, not read (§6.4) |
| **Comparison key moment** | The non-default approach ends on comparison bars ("Brute force · 5 checks" vs "Hash map · 4 lookups", "Same answer, more work") | Makes cost visible, not just stated (SPEC goal 3, FR-23) |
| **Real-world scenarios** | A "Real world" strip above the visualization: icon well, title, one-sentence story, mapping chips (`nums = item prices`, `target = gift card value`), and a name under each index (Pens, Notebook, Mug, Socks) | The learner sees where the problem shows up in real life within 30 seconds (SPEC goal 1, §8.3) |
| **Sizes** | Cells 52px with a 10px gap on desktop, 38px with a 6px gap under 600px; values in JetBrains Mono 17px; one column under 900px; content max width 1180px | Big cells carry pointer tags, names and state rings without crowding; "the visualization card is the picture" |
| **Colour and type** | Harness tokens only: one blue accent, slate, success and danger; Inter 400/500 for UI, JetBrains Mono for code and values; light and dark share one structure | Quiet surfaces so the animation states (compare, found, rejected) are the only strong colour on screen |
| **Motion** | One easing, `cubic-bezier(.2, 0, 0, 1)`; reduced motion makes transitions effectively instant; the reveal fades the locked card, collapses the problem card and glides the visualization card to its new column | Calm and exact, no bounce or loops (VS-30, VS-35) |
| **Player** | First / back / Play / forward / last, a speed select, "Step N of M" and a scrubber, inside the visualization card; narration band with a key-moment tag above it | One frame per step, so the highlighted code line always matches the picture (SPEC goal 4) |
| **Code** | Code panel with language tabs and the current step's lines highlighted, driven by the step markers stored in the snippet | Same step keys in every language (EN-13 to EN-15) |

## How the app checks it matches

`web/e2e/visual/ac9-prototype.spec.ts` loads the prototype and the production Two Sum page side by side at 1280×800
and 390×844, light and dark, with reduced motion, on four Example 1 states (explainer last frame, hash map frame 0,
hash map "Found the pair", brute force last frame). It compares computed styles of matched elements and runs a
pixel diff of the visualization card; `delivered` needs a diff ratio of 0.05 or less (D-024, D-042). Measured: 1280
0.004–0.011, 390 Stage 1 0.018, 390 Stage 2 0.062–0.068 (explained below). Screenshots of every pair and diff are
written to `.harness/screenshots/ac9/`. AC-9 and VS-60 stay `partial` until a human signs those screenshots off.

## Where the app deviates

SPEC.md wins where it and the prototype disagree (VS-61).

| Deviation | Prototype | App | Source |
|---|---|---|---|
| **Fixed mobile player bar** | Player wraps inside the visualization card at every width | Below 640px the player is one row fixed to the bottom of the screen, above the bottom nav; page content ends above it. This is ~90% of the differing pixels in the 390px Stage 2 diff, which is why that case exceeds 0.05 | VS-61, D-042 |
| **More than one page** | Single page | Catalogue (`/`), About (`/about`), Not found, deep links (`?view=&approach=&lang=&ex=&frame=` or `&in=`), app shell with top nav (bottom nav on phones) and the disclaimer footer | VS-61, FR-1, FR-49 |
| **Languages** | Python, JavaScript, TypeScript | Same three tabs (VS-61 restates it; no other languages were added) | VS-61 |
| **Styling as tokens, not one file** | Absolute geometry and pseudo-elements in one stylesheet | Visualization styling lives in `web/src/viz/primitives/viz.css` using only design tokens (`--ds-*` plus `--viz-slate15`, `--viz-on-accent`); app chrome uses the harness design-system kit and Tailwind `ds-*` classes | D-034 |
| **Compact breakpoint** | 600px | 640px for the visualization's compact sizes (38px cells) | D-034 |
| **Value font size on phones** | 15px under 640px | The prototype uses 17px at every width; the app follows VS-51 (15px under 640px), as D-034 intended (spec over prototype). This adds a small measured difference to the AC-9 390px check | VS-51, D-034 |
| **Matching method** | n/a | Matched by computed styles and a pixel-diff threshold, not pixel-identical; prototype Google Fonts are routed to the app's self-hosted files during the test only | D-024 |
| **Same engine for every problem** | Hand-written tracers for Two Sum | The prototype's look is generalised into reusable primitives (array, hash map, pair grid, stack, tree, graph, grid, DP table, timeline, heap, bucket, ...) so all 13 problems share it; Two Sum is the reference case | §6, D-035 |
