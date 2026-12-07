#!/usr/bin/env bash
# Proves the verifier itself works (PLAN: verifier tests): a correct snippet passes, a deliberately wrong one fails,
# a tsc --strict error fails, and linked-list / tree inputs and outputs are marshalled both with the runner's
# ListNode/TreeNode and with a file's own definitions; arguments follow meta.json io.inputs order; integers compare
# exactly; and a crashed runner (no result rows) fails the run.
# Usage: verifier/test/selftest.sh   (runs verifier/run-local.sh on verifier/test/fixtures)
set -uo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
json="$(mktemp)"
trap 'rm -f "$json"' EXIT

VERIFY_JSON="$json" "$here/../run-local.sh" "$here/fixtures" >/dev/null 2>&1
code=$?
[ -s "$json" ] || { echo "selftest: verifier produced no results (exit $code)"; exit 1; }

# Runner crash: wrappers that answer --version but die when asked to run a runner script.
fake="$(mktemp -d)"
trap 'rm -f "$json"; rm -rf "$fake"' EXIT
cat >"$fake/python" <<'SH'
#!/usr/bin/env bash
case "${1:-}" in *run.py) echo "simulated crash" >&2; exit 3 ;; esac
exec python3 "$@"
SH
cat >"$fake/node" <<'SH'
#!/usr/bin/env bash
case "${1:-}" in *run.mjs) echo "simulated crash" >&2; exit 3 ;; esac
exec node "$@"
SH
chmod +x "$fake/python" "$fake/node"
tsc="$here/../node_modules/.bin/tsc"
one="$here/fixtures/problems/invert-tree"
TSC="$tsc" PYTHON="$fake/python" NODE="$fake/node" "$here/../verify.sh" "$one" >/dev/null 2>&1
both_crash=$?
TSC="$tsc" NODE="$fake/node" "$here/../verify.sh" "$one" >/dev/null 2>&1
node_crash=$?
TSC="$tsc" "$here/../verify.sh" "$one" >/dev/null 2>&1
healthy=$?

python3 - "$json" "$code" "$both_crash" "$node_crash" "$healthy" <<'PY'
import json, sys

rows = {(r["problem"], r["approach"], r["lang"]): r for r in map(json.loads, open(sys.argv[1]))}
code = int(sys.argv[2])
both_crash, node_crash, healthy = map(int, sys.argv[3:6])
langs = ("python", "javascript", "typescript")
checks = []

def expect(name, ok):
    checks.append(ok)
    print(("ok   " if ok else "FAIL ") + name)

def status(p, a, l):
    r = rows.get((p, a, l))
    return r["status"] if r else None

for l in langs:
    expect(f"correct snippet passes [{l}]", status("add-k", "correct", l) == "pass")
    expect(f"wrong snippet fails [{l}]", status("add-k", "wrong", l) == "fail")
    expect(f"list marshalling, runner ListNode [{l}]", status("reverse-list", "iterative", l) == "pass")
    expect(f"list marshalling, file's own ListNode [{l}]", status("reverse-list", "with-defs", l) == "pass")
    expect(f"tree marshalling [{l}]", status("invert-tree", "recursive", l) == "pass")
expect("tsc --strict error fails the TypeScript run", status("add-k", "strict-error", "typescript") == "tsc-error")
expect("tsc error names the strict-mode rule (TS7006)",
       "TS7006" in (rows.get(("add-k", "strict-error", "typescript")) or {}).get("error", ""))
expect("same file passes in Python and JavaScript",
       status("add-k", "strict-error", "python") == "pass" and status("add-k", "strict-error", "javascript") == "pass")
for l in langs:
    expect(f"arguments follow meta.json io.inputs order, not tests.json key order [{l}]",
           status("arg-order", "correct", l) == "pass")
    expect(f"integers compare exactly: 1000000001 != 1000000000 [{l}]", status("int-exact", "off-by-one", l) == "fail")
    expect(f"floats compare with a tolerance: 0.1 + 0.2 == 0.3 [{l}]", status("int-exact", "exact", l) == "pass")
expect("verify exits non-zero when anything fails", code != 0)
expect("verify exits non-zero when both runners crash (no result rows)", both_crash != 0)
expect("verify exits non-zero when one runner crashes (missing language rows)", node_crash != 0)
expect("verify exits 0 on a healthy all-pass problem", healthy == 0)
sys.exit(0 if all(checks) else 1)
PY
