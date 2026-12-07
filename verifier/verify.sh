#!/usr/bin/env bash
# Verifier entry point (EN-23): runs every problem's tests.json against every approach in Python, JavaScript and
# TypeScript (tsc --strict), prints a pass/fail table and exits non-zero on any failure, missing file or tsc error.
#
# Usage: verify.sh [dir]   dir is a content dir holding problems/<slug>/, a problems dir, or one problem dir (default: ../content next to this script,
#                                    or /work/content in the image)
# Env:   PYTHON (default python3), NODE (default node), TSC (default tsc; must be TypeScript 5)
#        VERIFY_JSON=<file>  also write every result as one JSON object per line to <file>
set -uo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
content="${1:-}"
if [ -z "$content" ]; then
  if [ -d /work/content ]; then content=/work/content; else content="$here/../content"; fi
fi
problems_dir="$content/problems"
[ -d "$problems_dir" ] || problems_dir="$content"

PYTHON="${PYTHON:-python3}"
NODE="${NODE:-node}"
export TSC="${TSC:-tsc}"

dirs=()
if [ -f "$content/tests.json" ]; then
  dirs+=("${content%/}")
else
  for d in "$problems_dir"/*/; do
    [ -f "$d/tests.json" ] || [ -f "$d/meta.json" ] || continue
    dirs+=("${d%/}")
  done
fi
if [ "${#dirs[@]}" -eq 0 ]; then
  echo "verify: no problems found under $problems_dir"
  exit 1
fi

echo "verify: ${#dirs[@]} problem(s) under $problems_dir"
echo "        $("$PYTHON" --version 2>&1) · node $("$NODE" --version) · $($TSC --version 2>&1 | head -1)"

results="$(mktemp)"
trap 'rm -f "$results"' EXIT
"$PYTHON" "$here/run.py" "${dirs[@]}" >>"$results" 2>"$results.py.err" || true
"$NODE" "$here/run.mjs" "${dirs[@]}" >>"$results" 2>"$results.js.err" || true
for err in "$results.py.err" "$results.js.err"; do
  [ -s "$err" ] && { echo "--- runner stderr ($err)"; cat "$err"; }
  rm -f "$err"
done
[ -n "${VERIFY_JSON:-}" ] && cp "$results" "$VERIFY_JSON"

"$PYTHON" - "$results" "${dirs[@]}" <<'PY'
import json, os, sys

rows = []
for line in open(sys.argv[1]):
    if line.strip().startswith("{"):
        try:
            rows.append(json.loads(line))
        except ValueError:
            pass
langs = ["python", "javascript", "typescript"]
table = {}
for r in rows:
    table.setdefault((r["problem"], r["approach"]), {})[r["lang"]] = r

# Every (problem, approach, language) must have a result row: approaches come from meta.json (or, without one, from
# the code files, as the runners do). A runner that crashed or skipped a file leaves a hole, and a hole fails.
def expected_approaches(d):
    meta = {}
    try:
        with open(os.path.join(d, "meta.json"), encoding="utf-8") as f:
            meta = json.load(f)
    except (OSError, ValueError):
        pass
    keys = [a["key"] for a in meta.get("approaches", []) if isinstance(a, dict) and "key" in a] if isinstance(meta, dict) else []
    if keys:
        return keys
    found = set()
    for name in os.listdir(d):
        base, ext = os.path.splitext(name)
        if ext in (".py", ".js", ".ts") and not name.endswith(".d.ts"):
            found.add(base)
    return sorted(found)

for d in sys.argv[2:]:
    problem = os.path.basename(os.path.normpath(d))
    if any(p == problem and a == "*" for p, a in table):
        continue  # the runner already reported a problem-level error row
    for a in expected_approaches(d) or ["*"]:
        table.setdefault((problem, a), {})

def cell(r):
    if r is None:
        return "NO RESULT"
    s = r["status"]
    if s == "pass":
        return f"ok {r['passed']}/{r['total']}"
    if s == "fail":
        return f"FAIL {r['passed']}/{r['total']}"
    return {"tsc-error": "TSC ERROR", "missing": "MISSING"}.get(s, "ERROR")

hdr = ["problem", "approach", *langs]
body = [[p, a, *(cell(cells.get(l)) for l in langs)] for (p, a), cells in sorted(table.items())]
widths = [max(len(str(x)) for x in col) for col in zip(hdr, *body)]
fmt = lambda row: "  ".join(str(x).ljust(w) for x, w in zip(row, widths))
print()
print(fmt(hdr))
print(fmt(["-" * w for w in widths]))
for row in body:
    print(fmt(row))

bad = [r for r in rows if r["status"] != "pass"]
missing_cells = [(p, a, l) for (p, a), cells in table.items() for l in langs if l not in cells]
if bad or missing_cells:
    print("\nFailures:")
    for r in bad:
        print(f"- {r['problem']}/{r['approach']} [{r['lang']}] {r['status']}" + (f": {r['error']}" if r.get("error") else ""))
        for f in r.get("failures", []):
            what = f"error {f['error']}" if "error" in f else f"got {json.dumps(f.get('got'))}"
            print(f"    case {f['case']}: input {json.dumps(f['input'])} expected {json.dumps(f['expected'])}, {what}")
    for p, a, l in missing_cells:
        print(f"- {p}/{a} [{l}] no result (runner crashed?)")
    print(f"\nverify: FAILED ({len(bad) + len(missing_cells)} of {len(rows) + len(missing_cells)} runs)")
    sys.exit(1)
if not rows:
    print("\nverify: FAILED (no results: both runners crashed?)")
    sys.exit(1)
print(f"\nverify: all {len(rows)} runs passed")
PY
