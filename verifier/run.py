#!/usr/bin/env python3
"""Run a problem's tests.json against every <approach>.py in its folder (EN-23).

Usage: run.py <problem_dir> [<problem_dir> ...]
Prints one JSON object per (problem, approach) on stdout:
  {"problem", "approach", "lang": "python", "status": "pass"|"fail"|"error"|"missing",
   "passed", "total", "failures": [...], "error": str|null}

Each code file runs as is (step markers and #region lines are comments). The file is executed with LeetCode's
ListNode/TreeNode and the usual typing names pre-defined; a file that defines its own ListNode/TreeNode overrides them.
"""

from __future__ import annotations

import collections
import heapq
import json
import math
import os
import re
import signal
import sys
import traceback
import typing
from collections import deque
from typing import Any

CASE_TIMEOUT_S = 5
MAX_FAILURES_SHOWN = 3


class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next


class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


# --- tests.json / meta.json (tolerant readers) -------------------------------------------------------------------


def load_json(path: str) -> Any:
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def read_tests(problem_dir: str) -> tuple[str | None, list[dict]]:
    data = load_json(os.path.join(problem_dir, "tests.json"))
    if isinstance(data, list):
        return None, data
    default_any = bool(data.get("anyOrder", False))
    cases = []
    for c in data.get("cases", []):
        c = dict(c)
        c.setdefault("anyOrder", default_any)
        cases.append(c)
    return data.get("function"), cases


def read_meta(problem_dir: str) -> dict:
    path = os.path.join(problem_dir, "meta.json")
    return load_json(path) if os.path.exists(path) else {}


def input_names(meta: dict) -> list[str] | None:
    """Parameter order from meta.json io.inputs[].name, or None when meta.json does not give it."""
    inputs = (meta.get("io") or {}).get("inputs")
    if isinstance(inputs, list) and inputs and all(isinstance(i, dict) and "name" in i for i in inputs):
        return [i["name"] for i in inputs]
    return None


def io_types(meta: dict) -> tuple[dict[str, str], str | None]:
    io = meta.get("io") or {}
    inputs = io.get("inputs") or []
    types: dict[str, str] = {}
    if isinstance(inputs, dict):
        for name, t in inputs.items():
            types[name] = t.get("type") if isinstance(t, dict) else t
    else:
        for i, inp in enumerate(inputs):
            if isinstance(inp, dict):
                types[inp.get("name", f"#{i}")] = inp.get("type")
    out = io.get("output")
    out_type = out.get("type") if isinstance(out, dict) else out
    return types, out_type


def approach_keys(problem_dir: str, meta: dict) -> list[str]:
    keys = [a["key"] for a in meta.get("approaches", []) if isinstance(a, dict) and "key" in a]
    if keys:
        return keys
    found = set()
    for name in os.listdir(problem_dir):
        base, ext = os.path.splitext(name)
        if ext in (".py", ".js", ".ts") and not name.endswith(".d.ts"):
            found.add(base)
    return sorted(found)


def function_name(problem_dir: str, meta: dict, fn: str | None) -> str | None:
    return fn or meta.get("function")


# --- marshalling ------------------------------------------------------------------------------------------------


def build_list(arr, node_cls):
    head = None
    for v in reversed(arr or []):
        head = node_cls(v, head)
    return head


def build_tree(arr, node_cls):
    if not arr or arr[0] is None:
        return None
    root = node_cls(arr[0])
    q = deque([root])
    i = 1
    while q and i < len(arr):
        node = q.popleft()
        if i < len(arr) and arr[i] is not None:
            node.left = node_cls(arr[i])
            q.append(node.left)
        i += 1
        if i < len(arr) and arr[i] is not None:
            node.right = node_cls(arr[i])
            q.append(node.right)
        i += 1
    return root


def list_to_array(node):
    out, seen = [], 0
    while node is not None:
        out.append(node.val)
        node = node.next
        seen += 1
        if seen > 100_000:
            raise RuntimeError("linked list output has a cycle")
    return out


def tree_to_array(root):
    if root is None:
        return []
    out, q = [], deque([root])
    while q:
        node = q.popleft()
        if node is None:
            out.append(None)
            continue
        out.append(node.val)
        q.append(node.left)
        q.append(node.right)
    while out and out[-1] is None:
        out.pop()
    return out


def to_plain(value, out_type):
    if out_type == "list" or (value is not None and hasattr(value, "val") and hasattr(value, "next")):
        return list_to_array(value)
    if out_type == "tree" or (value is not None and hasattr(value, "val") and hasattr(value, "left")):
        return tree_to_array(value)
    if isinstance(value, tuple):
        value = list(value)
    if isinstance(value, list):
        return [to_plain(v, None) for v in value]
    if isinstance(value, dict):
        return {k: to_plain(v, None) for k, v in value.items()}
    return value


# --- comparison -------------------------------------------------------------------------------------------------


def canonical(value):
    """Order-insensitive form at every nesting level (anyOrder)."""
    if isinstance(value, list):
        items = [canonical(v) for v in value]
        return sorted(items, key=lambda v: json.dumps(v, sort_keys=True))
    if isinstance(value, dict):
        return {k: canonical(v) for k, v in value.items()}
    return value


def equal(a, b) -> bool:
    if isinstance(a, bool) or isinstance(b, bool):
        return type(a) is type(b) and a == b
    if isinstance(a, int) and isinstance(b, int):
        return a == b  # integers compare exactly; tolerance is for floats only
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return math.isclose(a, b, rel_tol=1e-9, abs_tol=1e-6)
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(equal(x, y) for x, y in zip(a, b))
    if isinstance(a, dict) and isinstance(b, dict):
        return a.keys() == b.keys() and all(equal(a[k], b[k]) for k in a)
    return a == b


# --- running ----------------------------------------------------------------------------------------------------


class CaseTimeout(Exception):
    pass


def _on_alarm(_signum, _frame):
    raise CaseTimeout(f"timed out after {CASE_TIMEOUT_S}s")


def snake(name: str) -> str:
    return re.sub(r"(?<!^)(?=[A-Z])", "_", name).lower()


def camel(name: str) -> str:
    head, *rest = name.split("_")
    return head + "".join(p[:1].upper() + p[1:] for p in rest)


def load_callable(path: str, fn: str):
    namespace: dict[str, Any] = {"__name__": "solution", "ListNode": ListNode, "TreeNode": TreeNode}
    for mod in (collections, heapq, math):
        namespace[mod.__name__] = mod
    for name in ("List", "Optional", "Dict", "Set", "Tuple", "Deque"):
        namespace[name] = getattr(typing, name)
    namespace.update(deque=deque, defaultdict=collections.defaultdict, Counter=collections.Counter)
    with open(path, encoding="utf-8") as f:
        source = f.read()
    exec(compile(source, path, "exec"), namespace)  # noqa: S102 - running repo content is the point
    candidates = [fn, snake(fn), camel(fn)]
    sol_cls = namespace.get("Solution")
    if sol_cls is not None:
        inst = sol_cls()
        for name in candidates:
            if hasattr(inst, name):
                return getattr(inst, name), namespace
    for name in candidates:
        if callable(namespace.get(name)):
            return namespace[name], namespace
    raise LookupError(f"no method {fn!r} on class Solution (or top-level function) in {os.path.basename(path)}")


def run_approach(problem: str, problem_dir: str, key: str, fn: str, cases: list[dict], meta: dict) -> dict:
    result = {"problem": problem, "approach": key, "lang": "python", "status": "pass", "passed": 0,
              "total": len(cases), "failures": [], "error": None}
    path = os.path.join(problem_dir, key + ".py")
    if not os.path.exists(path):
        result.update(status="missing", error=f"{key}.py not found")
        return result
    try:
        func, ns = load_callable(path, fn)
    except Exception as exc:  # noqa: BLE001
        result.update(status="error", error=f"{type(exc).__name__}: {exc}")
        return result
    in_types, out_type = io_types(meta)
    order = input_names(meta)
    list_cls, tree_cls = ns.get("ListNode", ListNode), ns.get("TreeNode", TreeNode)
    for idx, case in enumerate(cases):
        inp = case.get("input", {})
        failure = {"case": idx, "input": inp, "expected": case.get("expected")}
        names = order if order is not None else list(inp.keys())
        absent = [n for n in names if n not in inp]
        if absent:
            failure["error"] = f"input is missing {', '.join(absent)} (meta.json io.inputs)"
            result["status"] = "fail"
            if len(result["failures"]) < MAX_FAILURES_SHOWN:
                result["failures"].append(failure)
            continue
        args = []
        for pos, name in enumerate(names):
            raw = inp[name]
            t = in_types.get(name) or in_types.get(f"#{pos}")
            if t == "list":
                args.append(build_list(raw, list_cls))
            elif t == "tree":
                args.append(build_tree(raw, tree_cls))
            else:
                args.append(json.loads(json.dumps(raw)))
        signal.signal(signal.SIGALRM, _on_alarm)
        signal.alarm(CASE_TIMEOUT_S)
        try:
            got = to_plain(func(*args), out_type)
        except Exception as exc:  # noqa: BLE001
            failure["error"] = f"{type(exc).__name__}: {exc}"
            tb = traceback.extract_tb(exc.__traceback__)
            lines = [f"line {fr.lineno}" for fr in tb if fr.filename == path]
            if lines:
                failure["error"] += f" ({lines[-1]})"
            got = None
        finally:
            signal.alarm(0)
        if "error" not in failure:
            expected = case.get("expected")
            ok = equal(canonical(got), canonical(expected)) if case.get("anyOrder") else equal(got, expected)
            if ok:
                result["passed"] += 1
                continue
            failure["got"] = got
        result["status"] = "fail"
        if len(result["failures"]) < MAX_FAILURES_SHOWN:
            result["failures"].append(failure)
    return result


def run_problem(problem_dir: str) -> list[dict]:
    problem = os.path.basename(os.path.normpath(problem_dir))
    meta = read_meta(problem_dir)
    try:
        fn, cases = read_tests(problem_dir)
    except (OSError, ValueError) as exc:
        return [{"problem": problem, "approach": "*", "lang": "python", "status": "error", "passed": 0,
                 "total": 0, "failures": [], "error": f"tests.json: {exc}"}]
    fn = function_name(problem_dir, meta, fn)
    keys = approach_keys(problem_dir, meta)
    if not fn or not cases or not keys:
        why = "no function name" if not fn else "no cases" if not cases else "no approaches"
        return [{"problem": problem, "approach": "*", "lang": "python", "status": "error", "passed": 0,
                 "total": len(cases), "failures": [], "error": why}]
    return [run_approach(problem, problem_dir, k, fn, cases, meta) for k in keys]


def main(argv: list[str]) -> int:
    if not argv:
        print("usage: run.py <problem_dir> [...]", file=sys.stderr)
        return 2
    sys.setrecursionlimit(10_000)
    ok = True
    for d in argv:
        for r in run_problem(d):
            ok = ok and r["status"] == "pass"
            print(json.dumps(r), flush=True)
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
