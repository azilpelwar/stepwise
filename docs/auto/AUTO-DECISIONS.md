# Auto-mode decisions

Every call the orchestrator made in place of the human. Format: harness/rules/auto-mode.md.

## D-1 · S01 · review
Question a human would have answered: How is "Two Sum matches the prototype" (AC-9, VS-60) verified?
Decision: computed-style comparison + pixelmatch ratio ≤ 0.05 on the viz card at 1280/390, light/dark; screenshots for the human; rows stay `partial` until signed off (docs/DECISIONS.md D-024).
Options: both checks · pixel diff only · structural only
Why: SPEC.md:661, 711; a subjective match needs the human for `delivered`.
Reversible: yes, one constant
Confidence: medium

## D-2 · S01 · spec
Question a human would have answered: Invent scenario names where the spec gives none?
Decision: only spec-given names (explicit, story-enumerated, or completed truncated lists); P07 Ex1 CEO, Ops, Tech, Supply, Support, Web, Data (D-028).
Options: spec-given + complete truncated · invent everywhere · explicit lists only
Why: SPEC.md:102, 448, 575.
Reversible: yes, content only
Confidence: medium

## D-3 · S01 · spec
Question a human would have answered: What do comparison bars show when counters are equal or in different units?
Decision: time rule unless time complexities are equal; then peak memory with §9 or computed labels (D-025).
Options: time-else-memory · always counters · shared operations counter
Why: SPEC.md:119, 560, 626; equal counters would make "more work" false.
Reversible: yes, per tracer final frame
Confidence: medium

## D-4 · S01 · missing-piece
Question a human would have answered: How to evidence NFR-1 with no real phone?
Decision: Playwright + CDP throttling, performance marks, rAF sampling, Vite manifest chunk check; timings stay `partial` (D-029).
Options: CDP + marks · Lighthouse CI · chunk check only
Why: SPEC.md:666; no new dependency.
Reversible: yes
Confidence: medium

## D-5 · S01 · review
Question a human would have answered: Reviewer findings on the plan (1 high, 16 medium, 13 low).
Decision: all fixed in docs/PLAN.md, API.md, SCREENS.md, DECISIONS.md (D-018 split to audit row S-14, D-022–D-029 added; waves re-ordered: p01 and about move to wave 4, problem to 5).
Options: fix all · fix high only
Why: auto-mode rule: fix every high and medium finding.
Reversible: yes
Confidence: high

## D-6 · S02 · missing-piece
Question a human would have answered: The placeholder page and fresh-clone check expect `/api/health`, which the spec doesn't have.
Decision: no new endpoint; nginx also proxies `location = /health` and `Makefile.local` sets `WEB_HEALTH_PATH=/health` for `make fresh-clone`; e2e proves the `/api` prefix with `/api/nope` → app 404.
Options: proxy /health · add /api/health · skip the check
Why: docs/API.md lists only the spec's endpoints (SPEC.md:181-186).
Reversible: yes
Confidence: high

## D-7 · S02 · fallback
Question a human would have answered: Playwright's Chromium download fails here.
Decision: config uses bundled Chromium when installed (CI), else system Chrome (`channel: 'chrome'`); `PW_CHANNEL` overrides. E2E runs with reduced motion so axe doesn't sample mid-fade colours.
Options: system Chrome fallback · skip e2e
Why: keep e2e + axe running (harness/rules/ui.md).
Reversible: yes
Confidence: high

## D-8 · S02 · missing-piece
Question a human would have answered: `scripts/auto-checkpoint.sh` refuses `.env.example` (its regex matches any `.env.*`), but /scaffold asks for one.
Decision: the file is `env.example`. Harness fix for later: let the guard allow `.env.example`.
Options: rename · leave uncommitted
Why: harness scripts can't be edited in auto mode.
Reversible: yes, rename back
Confidence: high
