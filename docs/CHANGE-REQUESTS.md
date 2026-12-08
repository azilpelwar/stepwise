# Change requests

Requirements that arrived after SPEC.md v2.0, numbered in order. CR-1 to CR-4 (2026-12-07) were handled before this
file existed; they are recorded in `CHANGELOG.md` and `docs/DECISIONS.md` (D-047 to D-050). Each CR below is the
human's request verbatim, then its items (`CR-n.k`), which `docs/PLAN.md` ("CR integration") and
`docs/SPEC-AUDIT.md` track.

## CR-5 Original examples, About page, deployment (2026-12-08)

> Handle this as a change request.
>
> 1. Originality fix. Modify these examples so they are no longer LeetCode's published inputs. Keep each example's scenario and teaching point; do not remove any example:
>    - invert-binary-tree: root [2,1,3]
>    - course-schedule: numCourses 4, prerequisites [[1,0],[2,0],[3,1],[3,2]] (this is LeetCode 210's Example 2)
>    - number-of-islands: grid ["11000","11010","00100","00011"] (a one-cell change from LeetCode's Example 2)
>    - valid-parentheses: "([)]"
>    Use new values that show the same idea (same shape of tree, a dependency diamond, the same island count logic, an interleaved bracket mismatch). Recompute expected outputs through the verifier, then update tests.json, explainer frames, scenarios and visual baselines.
>    Leave trivial edge inputs ([], n = 1, single element, empty string) unchanged.
> 2. Sweep all 13 problems: compare every example and test input against LeetCode's published examples for that problem. List any that are identical or differ by one element, and fix them the same way. Report the list.
> 3. About page:
>    - Shorten "How Stepwise was built" to two sentences: built by coding agents inside my agent harness from a written spec, with me setting direction and reviewing. Link to the repo. Remove the list of build documents.
>    - Move "Player shortcuts" and "What the colours and marks mean" into a help panel opened from a "?" button on the player. Keep one line on About pointing to it.
>    - In Credits, state plainly: "Not affiliated with LeetCode."
>    - Add "More apps by Ankur Zilpelwar: zilpelwar.com" in the footer.
> 4. Deployment: run make fresh-clone in CI on a normal runner, and write the exact host-proxy steps for stepwise.zilpelwar.com, including HOST_PROXY_CIDR. Confirm port 8080 is reachable only through the proxy.
> Re-run the spec audit at the end and update the counts.

Items:

| ID | Rule |
|---|---|
| CR-5.1 | The four named examples get original inputs with the same idea and scenario; expected outputs from the verifier; tests.json, explainer frames, scenarios and EN-27 baselines updated. Trivial edge inputs unchanged. |
| CR-5.2 | Every example and test input of all 13 problems compared with LeetCode's published examples; any identical or one-element-off input replaced the same way, and listed (D-052). |
| CR-5.3 | About "How Stepwise was built": two sentences (coding agents, agent harness, written spec, human direction and review), a repo link, no build-document list. Supersedes CR-2's removal. |
| CR-5.4 | About Credits states "Not affiliated with LeetCode." as its own line. |
| CR-5.5 | Footer adds "More apps by Ankur Zilpelwar: zilpelwar.com", linked. The FR-2 line stays word for word. |
| CR-5.6 | Player shortcuts and the legend move to a help panel opened by a "?" button on the player; About keeps one line pointing to it. |
| CR-5.7 | CI runs `make fresh-clone` on a normal GitHub runner. |
| CR-5.8 | `docs/DEPLOY.md` gives the exact host-proxy steps for stepwise.zilpelwar.com, including `HOST_PROXY_CIDR`; a production override keeps port 8080 reachable only through the proxy. |
| CR-5.9 | Spec audit re-run, counts updated. |
