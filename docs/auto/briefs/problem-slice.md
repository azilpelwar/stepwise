# Brief: problem slice (auto mode)

Used by the orchestrator for every `slice problem:<slug>` step. Placeholders: <slug>, <Pnn>, <owned primitives>.

You are a build subagent in an agent-harness AUTO-MODE run in /home/user/stepwise. Other subagents may work in
parallel on other problems; write only your own files (below). Step: problem slice for <Pnn> `<slug>`.

Read first: CLAUDE.md, AGENTS.md, harness/rules/00-core.md, ui.md, design-system.md, testing.md, auto-mode.md
(step worker: never wait or ask; decide; list decisions in your reply), docs/PLAN.md ("Problem slice checklist"),
docs/CONTENT-FORMAT.md, docs/DECISIONS.md (all; esp. D-007, D-016, D-023, D-025, D-028, D-030–D-034),
SPEC.md §6, §7, §8 and the <Pnn> section of §9 (your source of truth), web/src/viz/engine/ (types, checks,
testing.ts contract, schemas/), web/src/viz/primitives/ (existing views, overlay, universal pieces, viz.css),
web/src/viz/problems/two-sum/ (the reference implementation of a problem: copy its structure and quality),
content/problems/two-sum/ (content reference), docs/design/prototype-two-sum.html (look and motion reference).

Write:
- content/problems/<slug>/: meta.json, summary.md (≤ 600, original), tests.json (3 examples + ≥ 5 original edge
  cases), one `<approach>.py|.js|.ts` per approach in §9 with step markers for exactly the step keys §9 lists,
  identical variable names and structure across languages (EN-16–EN-20), helpers/definitions regions where needed.
  Hint and watch-out verbatim from §9. Example values, scenario titles and stories verbatim from §9; names per D-028.
  Original narration for goal/answer/watchOut (≤ 140 chars, scenario words).
- web/src/viz/problems/<slug>/: explainer.ts, `<approach>.trace.ts` per approach, reference.ts (independent),
  inputs.ts (limits, validate with the exact §9 messages, randomValid(seed)), layout.ts (panel layout for the
  page), index.ts (exports the problem module in the same shape as two-sum's), `<slug>.test.ts` using
  engine/testing.ts runProblemChecks (EN-8, EN-13–EN-15, EN-22, EN-24–EN-26) + EN-21 messages + EC-7 empty input.
- Signatures exactly as §9 describes (panels, motions, counter label, steps, key moments, comparison per D-025).
- Owned primitives: <owned primitives> → web/src/viz/primitives/<Name>View.tsx (+ test) and
  web/src/viz/engine/schemas/<kind>.ts, matching the existing primitives' look (viz.css tokens only), §6.1 states
  with non-colour cues, VS-53 empty outline, VS-55 sizing. Register views via panelViews like the existing ones.
- Do NOT edit shared files: web/src/viz/problems/index.ts, web/src/viz/engine/schemas/index.ts,
  web/src/components/ui/Icon.tsx, content/icons.json, docs/DECISIONS.md, viz.css (put new styles in
  `web/src/viz/primitives/<Name>View.css` or a problem-scoped css file). List the lines the orchestrator must add
  to the shared files in your reply.

Never git add/commit/push; never touch .claude/, harness/, scripts/, AGENTS.md, CLAUDE.md, SPEC.md, test/human/.
Checks: `npm --prefix web run lint && npm --prefix web run typecheck && npx --prefix web vitest run
src/viz/problems/<slug> src/viz/primitives` and `bash verifier/verify.sh content/problems/<slug>` all green.
Then update docs/SPEC-AUDIT.md rows for <Pnn> and your primitives: at most `partial` until the orchestrator sees
the problem in the running app.

Reply ≤ 25 lines: files, test counts, verifier table, decisions, shared-file lines to add, open issues.
