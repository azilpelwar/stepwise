# Screens

Visual reference for the problem screen: `docs/design/prototype-two-sum.html` (VS-60). Where it and SPEC.md disagree,
SPEC.md wins (VS-61). Every screen: inside `AppShell` (FR-1) with the disclaimer footer (FR-2), light and dark,
works at 375px, keyboard only, axe clean.

| Screen | Route | Auth | API calls | Lead | Primary action |
|---|---|---|---|---|---|
| Catalogue | `/` | none | `GET /api/patterns`, `GET /api/problems` | the problem list grouped by pattern | "Continue" (last opened problem) or "Start with Two Sum" |
| Problem | `/p/:id` (old `/p/:slug` links move to it, D-057) | none | `GET /api/problems/:id` | Stage 1: explainer at frame 0. Stage 2: visualization card | Stage 1: "Reveal solution". Stage 2: Play / Pause |
| About | `/about` | none | none | "What Stepwise is" | none (links only) |
| Not found | any other route, unknown slug | none | none | "Problem not found" | "Back to all problems" |

## Navigation

Top bar (bottom bar below `md`): "Problems" → `/`, "About" → `/about`. No theme toggle: the theme follows the OS (D-056). Catalogue rows → `/p/:id`.
No login or logout.

## Catalogue (`/`) — FR-3 to FR-6, FR-45, FR-50

- Header band: h1 "Problems", "13 interview problems, explained step by step.", "N of 13 viewed" (from
  `stepwise.viewed`), primary button "Continue" (the problem title as muted text beside it, D-027) when `stepwise.lastOpened` names a known problem, else
  "Start with Two Sum".
- Filters row: search (0-60 chars, trimmed, title or LeetCode number, case-insensitive), difficulty chips
  All/Easy/Medium/Hard, pattern select, status chips All/Not viewed/Viewed/Bookmarked; AND-combined; mirrored to
  `?q=&difficulty=&pattern=&status=`; unknown values ignored.
- One section per pattern in `sortOrder` with name and count. Row: number, title, difficulty (StatusDot + text),
  approach count, Example 1 scenario title (muted), viewed indicator, bookmark toggle (`aria-pressed`).
- States: loading = skeleton rows; empty = "No problems match these filters" + "Clear filters"; error = API
  message + "Try again"; success = list.

## Problem (`/p/:id`) — FR-7 to FR-42, FR-49, VS-35, EC-1..EC-23

- Header band (FR-7), stage indicator.
- **Stage 1** (FR-8–FR-18): problem card (summary, IO rows hover-linked to the explainer, constraints collapsible,
  3 example cards with mini previews), explainer card (scenario strip, lead panel with names, player without
  speed), locked solution card (code-shaped skeleton, "Show a hint", "Reveal solution"). Layout per spec line 92.
- **Stage 2** (FR-19–FR-42): problem bar, insight, visualization card (approach panels, narration band, player),
  code panel (3 tabs, highlight), Variables, Input panel (examples + Custom form), complexity card. Layout per
  spec line 113.
- Reveal transition (VS-35), Hide solution (reverse).
- Deep links (FR-49), Copy link (EC-15 fallback), bookmark toggle.
- States: loading = skeleton cards shaped like Stage 1; error = API message + "Try again" (EC-13); 404 → Not
  found view (EC-1); success = Stage 1 or 2.
- Custom input form fields per problem type (§7.5) with the §9 limits; errors under each field (`role="alert"`).

## About (`/about`) — FR-43

Sections: what Stepwise is; how a problem works (ends with one line pointing to the player help panel); how Stepwise
was built (two sentences and a link to the repository, CR-5.3); credits and disclaimer (opens with "Not affiliated
with LeetCode."); licence. No loading/empty/error states (static). The player shortcuts table and the visual-state
legend moved to the player help panel (CR-5.6, D-053).

## Player help panel (CR-5.6)

A round "?" button after the player's step count, in both stages, opens a `Dialog` titled "Player help": the
FR-24..FR-28 shortcut table and the §6.1 legend drawn with the real `ArrayView`. Esc or Close shuts it and focus
returns to the "?". Keys pressed inside the dialog never move the player.

## Footer (every screen)

The FR-2 sentence word for word, then "More apps by Ankur Zilpelwar: zilpelwar.com" (link to https://zilpelwar.com,
CR-5.5).

## Route errors

A failed lazy chunk (ProblemView, About) or a render error shows an in-shell error with "Reload" (`RouteError`,
D-042), never a blank page.

## Not found

EmptyState-style view: "Problem not found" for both unknown slugs and unknown routes (SPEC line 74), muted sentence,
"Back to all problems" link button.
