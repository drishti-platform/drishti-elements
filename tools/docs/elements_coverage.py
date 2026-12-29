#!/usr/bin/env python3
# Drishti Elements
#
# Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>.
# All rights reserved.
#
# PROPRIETARY.
#
# This file is the proprietary property of Ashutosh Sinha.
# Copying, use, modification or distribution of this file, via any medium,
# is not permitted except with the express prior written permission of the
# copyright holder.
#
# See the LICENSE file in the root of this repository.
"""The documentation coverage guard: every custom element and library is documented and shown, against a shrinking baseline.

    python3 tools/docs/elements_coverage.py --check      # exit 1 on a finding the baseline does not hold, or a baseline row that is fixed
    python3 tools/docs/elements_coverage.py --report     # the findings per rule, and how many the baseline holds
    python3 tools/docs/elements_coverage.py --shrink     # drop the fixed rows from the baseline (never adds one)

A finding is ``<rule> <subject>``. The rules:

* elements: ``page`` (no ``docs/components/<tag>.md``), ``note`` (no note ``tools/docs/notes/components/<tag>.md``), ``note-section``
  (the note lacks "When to use" or "Accessibility"), ``example`` (no example shows the element);
* fields of an element: ``attr-words``, ``attr-type`` (an attribute with no option of its name and no type), ``attr-example`` (no example sets
  it), ``prop-words``, ``prop-type`` (typed ``unknown``), ``method-words``, ``event-words``, ``event-detail`` (no ``detail`` type),
  ``event-example`` (no example listens to it); a field "words" are missing when it has none or only the stock words of the contract;
* options: ``option-words`` (an option of an element's options typedef without words);
* libraries: ``gallery`` (a library of the catalogue no demo shows), ``feature-page`` (a library without an element of its own and
  without a feature page);
* examples: ``descriptor`` (a demo whose examples are not descriptors: an example with no id or no component, so no single source),
  ``example-error`` (the writer could not print it), ``example-placed`` (on no generated page), ``example-id`` (a page names an example id no
  example has).

The baseline (``tests/docs_coverage_baseline.json``) lists today's open findings per rule. A new finding is red; a fixed one must leave the
baseline (``--shrink``), so the list only shrinks. S14 ends with the element rules at zero; the option and feature rules shrink in S15."""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "elements"))
import elements_pages  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
BASELINE = ROOT / "tests" / "docs_coverage_baseline.json"
RULES = ("page", "note", "note-section", "example", "attr-words", "attr-type", "attr-example", "prop-words", "prop-type", "method-words",
         "event-words", "event-detail", "event-example", "option-words", "gallery", "feature-page", "descriptor", "example-error",
         "example-placed", "example-id")
#: the rules that must reach zero in S14 (the others shrink in S15)
ELEMENT_RULES = RULES[:13]
STOCK = {"", "watched: a change draws the element again", "read when the element joins the page", "read and write", "read", "write"}


def words_missing(text: str) -> bool:
    return " ".join((text or "").split()).strip(" .").lower() in STOCK


def page_examples(root: Path) -> dict[str, list[str]]:
    """example id -> every Markdown document (docs/ and the notes) that names it with a fenced ``example <id>`` block."""
    out: dict[str, list[str]] = {}
    for f in sorted((root / "docs").rglob("*.md")) + sorted((root / "tools" / "docs" / "notes").rglob("*.md")):
        for m in re.finditer(r"^\s*`{3,}example +(\S+)", f.read_text(encoding="utf-8"), re.M):
            out.setdefault(m.group(1), []).append(f.relative_to(root).as_posix())
    return out


def findings(els: list[dict], demo_list: list[dict], libraries: dict, root: Path = ROOT) -> list[str]:
    """Every open finding, sorted: ``<rule> <subject>``."""
    tags = {e["tag"] for e in els}
    exs = elements_pages.examples(demo_list, tags, {e["component_class"]: e["tag"] for e in els if e.get("component_class")})
    out: set[str] = set()
    shown = {x["component"] for x in exs}
    for e in els:
        t = e["tag"]
        if not (root / "docs" / "components" / f"{t}.md").is_file():
            out.add(f"page {t}")
        n = elements_pages.note("components", t, root)
        if n is None:
            out.add(f"note {t}")
        else:
            for sec in elements_pages.REQUIRED_NOTE:
                if not elements_pages.section(n, sec):
                    out.add(f"note-section {t}:{sec}")
        if t not in shown:
            out.add(f"example {t}")
        mine = [x for x in exs if x["component"] == t]
        # one rule with the descriptor checker: an attribute the kits drive as a property (value, disabled) is set by an example that sets the
        # property of the same name; a descriptor writes it under props, never attrs
        # an attribute that reflects an option of its name (label, step) is also set by an example that writes the option (a split takes its
        # settings with its panes, in its options)
        set_attrs = {a for x in mine for a in x["coverage"].get("attributes", []) + x["coverage"].get("properties", []) + x["coverage"].get("optionKeys", [])}
        heard = {v for x in mine for v in x["coverage"].get("events", [])}
        for a in e.get("attributes", []):
            if a["ignored"]:
                continue
            if words_missing(a["words"]):
                out.add(f"attr-words {t}:{a['name']}")
            if not a["option"] and a["name"] != "options-json" and not a.get("typed"):
                out.add(f"attr-type {t}:{a['name']}")
            if a["name"] not in set_attrs and a["name"] != "options-json":
                out.add(f"attr-example {t}:{a['name']}")
        for p, f in e.get("fields", {}).items():
            if words_missing(f["words"]):
                out.add(f"prop-words {t}:{p}")
            if f["type"] in ("", "unknown"):
                out.add(f"prop-type {t}:{p}")
        for m, w in e.get("method_docs", {}).items():
            if words_missing(w):
                out.add(f"method-words {t}:{m}")
        for ev, d in e.get("event_docs", {}).items():
            if words_missing(d["words"]):
                out.add(f"event-words {t}:{ev}")
            if not d["detail"]:
                out.add(f"event-detail {t}:{ev}")
            family = ev.split("<")[0]                        # drishti:shell-<name> stands for every event of that prefix
            if ev not in heard and not ("<" in ev and any(h.startswith(family) for h in heard)):
                out.add(f"event-example {t}:{ev}")
        for r in (e.get("options") or {}).get("rows", []):
            if words_missing(r["words"]):
                out.add(f"option-words {t}:{r['name']}")
    demo_libs = {d["library"] for d in demo_list} | {x["library"] for x in exs}
    for lib, spec in libraries.items():
        if spec.get("legacy"):
            continue
        if lib not in demo_libs:
            out.add(f"gallery {lib}")
        if lib not in {e["library"] for e in els} and not (root / "docs" / "features" / f"{lib}.md").is_file():
            out.add(f"feature-page {lib}")
    for d in demo_list:
        if any(not ex.get("id") or not ex.get("component") for ex in d.get("examples") or []):
            out.add(f"descriptor {d['id']}")
    for x in exs:
        if x["error"]:
            out.add(f"example-error {x['id']}")
    named = page_examples(root)
    generated = {i for i, docs in named.items() if any(p.startswith(("docs/components/", "docs/features/")) for p in docs)}
    for x in exs:
        if x["id"] not in generated:
            out.add(f"example-placed {x['id']}")
    ids = {x["id"] for x in exs}
    for i, docs in named.items():
        if i not in ids:
            out.update(f"example-id {p}:{i}" for p in docs)
    return sorted(out)


def load_baseline(path: Path = BASELINE) -> list[str]:
    if not path.is_file():
        return []
    data = json.loads(path.read_text(encoding="utf-8"))
    return sorted(f"{rule} {s}" for rule, subjects in data.get("rules", {}).items() for s in subjects)


def baseline_text(rows: list[str]) -> str:
    rules: dict[str, list[str]] = {r: [] for r in RULES}
    for row in rows:
        rule, _, subject = row.partition(" ")
        rules.setdefault(rule, []).append(subject)
    data = {"about": "Open findings of tools/docs/elements_coverage.py: the list only shrinks (a fixed row leaves it with --shrink; a new finding is red). "
                     "The element rules reach zero in S14.",
            "counts": {r: len(v) for r, v in rules.items() if v}, "rules": {r: sorted(v) for r, v in rules.items() if v}}
    return json.dumps(data, indent=1, ensure_ascii=False) + "\n"


def compare(found: list[str], base: list[str]) -> tuple[list[str], list[str]]:
    """(new findings the baseline does not hold, baseline rows that are fixed)."""
    f, b = set(found), set(base)
    return sorted(f - b), sorted(b - f)


def gather(root: Path = ROOT) -> list[str]:
    import custom_elements                                                  # noqa: E402  (Node reads the elements)
    sys.path.insert(0, str(root / "tools" / "elements"))
    import manifest as manifest_reader                                      # noqa: E402
    libs = manifest_reader.load(root / "elements")["libraries"]
    return findings(custom_elements.elements(root), elements_pages.demos(root), libs, root)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--check", action="store_true")
    g.add_argument("--report", action="store_true")
    g.add_argument("--shrink", action="store_true")
    g.add_argument("--record", action="store_true", help=argparse.SUPPRESS)       # the first baseline only (refused when one exists)
    a = ap.parse_args(argv)
    found = gather()
    base = load_baseline()
    new, fixed = compare(found, base)
    if a.record:
        if BASELINE.is_file():
            print("elements coverage: a baseline exists; it only shrinks (--shrink)", file=sys.stderr)
            return 1
        BASELINE.write_text(baseline_text(found), encoding="utf-8")
        print(f"wrote {BASELINE.relative_to(ROOT)} ({len(found)} findings)")
        return 0
    if a.shrink:
        BASELINE.write_text(baseline_text(sorted(set(base) - set(fixed))), encoding="utf-8")
        print(f"{BASELINE.relative_to(ROOT)}: {len(fixed)} fixed rows removed, {len(base) - len(fixed)} left")
        return 1 if new else 0
    if a.report:
        counts: dict[str, list[int]] = {}
        for row in found:
            counts.setdefault(row.split(" ")[0], [0, 0])[0] += 1
        for row in base:
            counts.setdefault(row.split(" ")[0], [0, 0])[1] += 1
        for rule in RULES:
            if rule in counts:
                print(f"{rule:15} open {counts[rule][0]:5}  baseline {counts[rule][1]:5}" + ("   (S14: zero)" if rule in ELEMENT_RULES else ""))
        print(f"{'all':15} open {len(found):5}  baseline {len(base):5}")
    for row in new:
        print(f"elements coverage: new finding: {row}", file=sys.stderr)
    for row in fixed:
        print(f"elements coverage: fixed, take it off the baseline (python3 tools/docs/elements_coverage.py --shrink): {row}", file=sys.stderr)
    if a.check and not new and not fixed:
        print(f"elements coverage: {len(found)} open findings, all on the baseline")
    return 1 if (new or fixed) and a.check else 0


if __name__ == "__main__":
    sys.exit(main())
