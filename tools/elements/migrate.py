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
"""The migration kit (3.7.0, package M17): what a page, a host or a test must change to move from the ten libraries of 3.6.0 to the fine ones.

    python3 tools/elements/migrate.py --scan FOLDER [--json] [--strict]    # report every old name and every reach into a module; edits NOTHING
    python3 tools/elements/migrate.py --table                              # the old-to-new name table (the one docs/topics/installing.md carries between its markers)

``--scan`` reads the text files below FOLDER (never writes, never follows a link out of it) and reports four kinds of finding, each with its
file, line, the text found and what to write instead:

* ``reach-in``    a path into another library's SOURCE (``drishti-core/src/drishti_resize.js``): a module that is not an entry was never public.
  The report says which library holds that module now; the fix is the name from that library's entry (``import { ... } from '<entry>'``), not the path.
* ``part-entry``  a path to a lazy part's entry module (``drishti-views/src/drishti_icons.js``): it was removed in 4.0.0. The fix is the entry of the library that replaced the part.
* ``old-name``    one of the ten 3.6.0 names (a quoted ``'drishti-grid'`` for ``load``, ``Drishti.elements.grid``, a ``drishti-grid/drishti_grid.js`` script or its
  sheet, an old entry module ``drishti-grid/src/drishti_index.js``) or one of the sixteen parts (``load('drishti-views-makers')``, ``'drishti-views:makers'``).
  The packs were removed in 4.0.0: the name no longer loads. The fix is the fine libraries the name stood for.

* ``old-option``  an earlier spelling of a grid option, method or event (``aggFunc``, ``applyTransaction``, ``rowDataUpdated``: the table of 5.0.0,
  ``RENAMED`` in drishti-grid-model): it still works and warns until 6.0.0. The fix is the new name; a method's or an event's is a grid's only
  (another library's own method of the same name is not one, nor a row model's ``applyTransaction``: the row-model contract keeps it). The key of a datasource request (``valueCols``) is not an option.

A path in a comment (a JSDoc ``import('...')`` type) is reported as ``type-ref``: it costs nothing at run time and is not counted by ``--strict``.

The folders it does not read: ``.git``, ``node_modules``, virtual environments, caches, and Elements' own trees (a folder holding ``drishti_train.json`` is a
source tree of the libraries themselves, one holding ``drishti-elements.json`` is a release tree, and a generated bundle is a file of one), because what
they hold is the libraries, not a consumer of them. A host's own libraries (``drishti_elements.json`` alone) ARE read: they are consumers.

The old-to-new table is the two constants below (OLD_MEMBERS, OLD_PART_LIBS): the nine old names were removed in 4.0.0 with their manifests, so the table
is written down here, once, and the guard in tests/test_elements_migrate.py holds it to the libraries of the tree."""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import manifest as manifest_reader          # the one reader of the library manifests
import renamed                              # the earlier spellings of grid options, methods and events (5.0.0)

HOME = Path(__file__).resolve().parents[2]
ELEMENTS = HOME / "elements"

#: The nine old names of 3.6.0 to 3.9.0 (generated packs, removed in 4.0.0) and the fine libraries each stood for, in the order the pack held them.
OLD_MEMBERS = {
    "drishti-core": ["drishti-kernel", "drishti-values", "drishti-visual", "drishti-keys", "drishti-resize", "drishti-app"],
    "drishti-inputs": ["drishti-inputs-core", "drishti-inputs-dates", "drishti-inputs-code", "drishti-inputs-forms", "drishti-inputs-filters"],
    "drishti-grid": ["drishti-tables", "drishti-grid-model", "drishti-grid-window", "drishti-grid-view", "drishti-grid-live"],
    "drishti-tree": ["drishti-tree-core", "drishti-tree-grid", "drishti-tree-spans", "drishti-tree-decomposition"],
    "drishti-data": ["drishti-data-core", "drishti-data-rdp"],
    "drishti-chart": ["drishti-chart-core", "drishti-chart-kinds", "drishti-chart-panels", "drishti-chart-vega", "drishti-maps", "drishti-chart-maps"],
    "drishti-graph": ["drishti-graph-core", "drishti-graph-table"],
    "drishti-events": ["drishti-events-core", "drishti-events-link"],
    "drishti-views": ["drishti-views-spec", "drishti-views-core", "drishti-views-kinds"],
}
#: The lazy parts of the old names that became libraries (``loadPart('<old>', '<part>')``, ``'<old>:<part>'``) and the library each became.
OLD_PART_LIBS = {
    "drishti-inputs:approval": ["drishti-inputs-approval"],
    "drishti-tree:sequence": ["drishti-tree-sequence"],
    "drishti-chart:geo": ["drishti-maps"],
    "drishti-chart:report": ["drishti-chart-report"],
    "drishti-events:worker": ["drishti-events-link"],
    "drishti-events:mock": ["drishti-events-mock"],
    "drishti-events:inspector": ["drishti-events-inspector"],
    "drishti-views:threads": ["drishti-views-threads"],
    "drishti-views:board": ["drishti-views-board"],
    "drishti-views:makers": ["drishti-views-makers"],
    "drishti-views:dense": ["drishti-views-dense"],
    "drishti-views:tabletools": ["drishti-views-tabletools"],
    "drishti-views:pages": ["drishti-views-pages"],
    "drishti-views:icons": ["drishti-icons"],
    "drishti-views:overlays": ["drishti-views-overlays"],
    "drishti-views:shell": ["drishti-views-shell"],
}
#: The entry module of each of the sixteen lazy parts of 3.6.0 (its manifest, ``parts.<part>.entry``): a path to one of them is a part entry.
OLD_PART_ENTRIES = {
    "drishti-inputs": {"approval": "drishti_approval.js"}, "drishti-tree": {"sequence": "drishti_sequence.js"},
    "drishti-chart": {"geo": "drishti_geohelper.js", "report": "drishti_chart-report.js"},
    "drishti-events": {"worker": "drishti_events-worker.js", "mock": "drishti_mock.js", "inspector": "drishti_inspector.js"},
    "drishti-views": {"threads": "drishti_threads.js", "board": "drishti_board.js", "makers": "drishti_makers.js", "dense": "drishti_dense.js",
                      "tabletools": "drishti_tabletools.js", "pages": "drishti_pages.js", "icons": "drishti_icons.js", "overlays": "drishti_overlays.js", "shell": "drishti_shell.js"},
}
TEXT = {".js", ".mjs", ".cjs", ".ts", ".html", ".htm", ".py", ".css", ".json", ".yaml", ".yml", ".md", ".txt", ".jinja", ".j2", ".tpl", ".xml", ".sh", ".cfg", ".toml"}
SKIP_DIRS = {".git", "node_modules", "__pycache__", ".venv", "venv", ".mypy_cache", ".pytest_cache", ".idea", ".tox", "dist", "build"}
MAX_BYTES = 2_000_000
KINDS = ("reach-in", "part-entry", "old-name", "old-option", "type-ref")
STRICT_KINDS = ("reach-in", "part-entry", "old-name", "old-option")

PATH = re.compile(r"(?<![\w-])(drishti-[a-z0-9]+(?:-[a-z0-9]+)*)/src/([\w.\-]+\.js)")
# 'drishti-views:makers', load('drishti-views-makers'), load('drishti-grid'), libs['drishti-grid'], { requires: ['drishti-core'] }
QUOTED_PART = re.compile(r"""(['"`])(drishti-[a-z]+):([a-z]+)\1""")
LOADPART = re.compile(r"""loadPart\(\s*(['"`])(drishti-[a-z]+)\1\s*,\s*(['"`])([a-z]+)\3""")
QUOTED = re.compile(r"""(['"`])(drishti-[a-z]+)\1(?!\s*\+)""")      # 'drishti-tree' + title: a name being built, not a library
#: <drishti-grid>, <drishti-chart>, <drishti-tree> and <drishti-graph> are custom elements that stay: a quoted tag name is not a library name.
TAG_CONTEXT = re.compile(r"""(?:createElement|querySelector(?:All)?|locator|get_attribute|eval_on_selector_all|wait_for_selector|closest|matches|customElements\.\w+|localName|tagName|\btag|ELEMENT\w*|ELEMENT_NAME\s*,|\bel|\bkind)\s*\(?\s*(?:[:=]=?=?)?\s*$""", re.I)
GLOBAL = re.compile(r"\bDrishti\.elements\.([a-z]+)(?:_([a-z]+))?\b")
FILE = re.compile(r"(?<![\w-])(drishti-[a-z]+)/drishti_([a-z_]+)\.(js|css)\b")
SCRIPT_TAG = re.compile(r"""(?:src|href)\s*=\s*["'][^"']*?/?drishti_([a-z]+)\.(js|css)["']""")
BARE_FILE = re.compile(r"""(['"`])(drishti_[\w\-]+\.js)\1""")
SRC_BASE = re.compile(r"""['"`][^'"`]*?(drishti-[a-z0-9]+(?:-[a-z0-9]+)*)/src/['"`]""")


class Tree:
    """What the Elements tree says about names: every library, the module files of each, the old names and what replaced them."""

    def __init__(self, elements: Path):
        self.elements = elements
        self.libs = manifest_reader.raw_libraries(elements)
        self.modules: dict[str, list[str]] = {}               # module file name -> the libraries that hold it (not the packs)
        self.entries: dict[str, set[str]] = {}                # library -> its entry file names
        for name, spec in self.libs.items():
            src = elements / name / "src"
            entry = Path(spec["entry"]).name
            self.entries[name] = {entry} | {Path(p["entry"]).name for p in (spec.get("parts") or {}).values() if p.get("entry")}
            if not src.is_dir():
                continue
            for f in sorted(src.glob("*.js")):
                self.modules.setdefault(f.name, []).append(name)

    def members(self, old: str) -> tuple[list[str], bool]:
        """The libraries an old name stood for (``[old]`` for a name that is still a library)."""
        return list(OLD_MEMBERS.get(old, [old])), False

    def part(self, old: str, part: str) -> tuple[list[str], bool]:
        """The library a lazy part became."""
        return list(OLD_PART_LIBS.get(f"{old}:{part}", [old])), False

    def part_of_entry(self, old: str, file: str) -> str | None:
        """The part of ``old`` whose entry module is ``file`` in 3.6.0."""
        for part, entry in OLD_PART_ENTRIES.get(old, {}).items():
            if entry == file:
                return part
        return None

    def is_old(self, name: str) -> bool:
        return name in OLD_MEMBERS


# ---- the table ----------------------------------------------------------------------------------------------------------------------------------

def table_rows(tree: Tree) -> tuple[list[tuple[str, list[str], bool]], list[tuple[str, list[str], bool]]]:
    libs = [(old, list(names), False) for old, names in OLD_MEMBERS.items()]
    parts = [(key, list(names), False) for key, names in OLD_PART_LIBS.items()]
    return libs, parts


def table_markdown(tree: Tree | None = None) -> str:
    """The old-to-new name table of docs/topics/installing.md (the two constants above)."""
    libs, parts = table_rows(tree or Tree(ELEMENTS))
    show = lambda names: ", ".join(f"`{n}`" for n in names)       # noqa: E731
    out = ["| Old name (removed in 4.0.0) | Stood for |", "|---|---|"]
    for old, names, _ in libs:
        out.append(f"| `{old}` | " + show(names) + " |")
    out += ["", "| Old part (`loadPart`, `'<library>:<part>'`) | Is the library |", "|---|---|"]
    for key, names, _ in parts:
        out.append(f"| `{key}` | {show(names)} |")
    return "\n".join(out) + "\n"


# ---- the scan -----------------------------------------------------------------------------------------------------------------------------------

def is_bundle(head: str) -> bool:
    return ("GENERATED by tools/elements/build.py" in head or "generated by tools/elements/build.py" in head
            or "Generated by python3 tools/docs/elements_api" in head)             # the gallery's catalogue: the libraries described, not a consumer


def walk(folder: Path):
    """Every text file below ``folder`` a consumer owns, in a stable order. A link is never followed; an Elements tree is not entered."""
    for cur, dirs, files in os.walk(folder, followlinks=False):
        here = Path(cur)
        if (here / "drishti_train.json").is_file() or (here / "drishti-elements.json").is_file():
            dirs[:] = []                                       # a source or release tree of the libraries themselves
            continue
        dirs[:] = sorted(d for d in dirs if d not in SKIP_DIRS and not (here / d).is_symlink())
        for f in sorted(files):
            p = here / f
            if p.suffix.lower() not in TEXT or p.is_symlink():
                continue
            try:
                if p.stat().st_size > MAX_BYTES:
                    continue
            except OSError:
                continue
            yield p


def in_comment(line: str, pos: int) -> bool:
    """A JSDoc type (``import('...')`` after the comment's star) or a line of a JavaScript comment: no code runs it."""
    s = line.lstrip()
    return s.startswith(("*", "/*", "//")) or "import(" in line[:pos]


def classify_path(tree: Tree, lib: str, file: str) -> tuple[str, str] | None:
    """(kind, advice) for a path ``lib/src/file``, or None when it is nothing to migrate (an entry of a fine library, or a module still where it was)."""
    spec = tree.libs.get(lib)
    if spec is None and not tree.is_old(lib):
        return None                                            # not an Elements library: a host's own (drishti-insight, drishti-risk) is the host's to reach into
    if file == "drishti_index.js":
        if tree.is_old(lib):
            names, _ = tree.members(lib)
            return "old-name", "the old entry module was removed in 4.0.0; import from " + ", ".join(names)
        return None
    if tree.is_old(lib):
        part = tree.part_of_entry(lib, file)
        if part:
            names, _ = tree.part(lib, part)
            return "part-entry", (f"the part '{part}' is " + ", ".join(names) + ": import from its entry") if names != [lib] else f"the part '{part}' is still a part of {lib}: load it by name"
    holders = tree.modules.get(file, [])
    if spec and lib in holders:
        return None if file in tree.entries.get(lib, set()) else ("reach-in", "a module of " + lib + " that its entry does not export: import the name from the entry, or ask for it to be exported")
    legacy = set(OLD_MEMBERS.get(lib, []))
    homes = [h for h in holders if h in legacy] or holders
    if homes:
        where = ", ".join(homes)
        return "reach-in", f"{lib} no longer holds this module: it is in {where}; import the name from that library's entry"
    return "reach-in", "a module of " + lib + " (not an entry): import the name from an entry"


def scan_file(tree: Tree, path: Path, rel: str, text: str) -> list[dict]:
    out, seen = [], set()

    def add(n: int, kind: str, found: str, advice: str) -> None:
        key = (n, kind, found)
        if key not in seen:
            seen.add(key)
            out.append({"file": rel, "line": n, "kind": kind, "found": found, "advice": advice})

    lines = text.splitlines()
    base_consts = {}                                           # a constant holding '<lib>/src/', so that part('drishti_icons.js') is a path under it
    for n, line in enumerate(lines, 1):
        for m in SRC_BASE.finditer(line):
            base_consts[m.group(1)] = n
    for n, line in enumerate(lines, 1):
        for m in PATH.finditer(line):
            lib, file = m.group(1), m.group(2)
            got = classify_path(tree, lib, file)
            if got:
                kind, advice = got
                add(n, "type-ref" if kind == "reach-in" and in_comment(line, m.start()) else kind, f"{lib}/src/{file}", advice)
        if base_consts:
            for m in BARE_FILE.finditer(line):
                file = m.group(2)
                for lib in base_consts:
                    if tree.is_old(lib) and tree.part_of_entry(lib, file):
                        got = classify_path(tree, lib, file)
                        if got:
                            add(n, got[0], f"{lib}/src/{file} (as '{file}' under a '{lib}/src/' constant)", got[1])
        for m in LOADPART.finditer(line):
            old, part = m.group(2), m.group(4)
            if tree.is_old(old):
                names, _ = tree.part(old, part)
                add(n, "old-name", f"loadPart('{old}', '{part}')", "load " + ", ".join(names))
        for m in QUOTED_PART.finditer(line):
            old, part = m.group(2), m.group(3)
            if tree.is_old(old) and not LOADPART.search(line[max(0, m.start() - 40):m.end() + 1]):
                names, _ = tree.part(old, part)
                add(n, "old-name", f"'{old}:{part}'", "use " + ", ".join(names))
        for m in QUOTED.finditer(line):
            old = m.group(2)
            if tree.is_old(old) and not TAG_CONTEXT.search(line[:m.start()]) and "custom element" not in line.lower():
                names, _ = tree.members(old)
                if names != [old]:
                    add(n, "old-name", f"'{old}'", "name " + ", ".join(names) + "")
        for m in GLOBAL.finditer(line):
            short = m.group(1)
            old = "drishti-" + short
            if tree.is_old(old) and old != "drishti-designer":
                if m.group(2):
                    if f"{old}-{m.group(2)}" in tree.libs or f"{old}:{m.group(2)}" not in OLD_PART_LIBS:
                        continue                                # Drishti.elements.chart_core: a fine library's global, not an old part
                    names, _ = tree.part(old, m.group(2))
                    add(n, "old-name", m.group(0), "the part is " + ", ".join(names))
                else:
                    names, _ = tree.members(old)
                    add(n, "old-name", m.group(0), "the names are on " + ", ".join(f"Drishti.elements.{x[len('drishti-'):].replace('-', '_')}" for x in names))
        for m in FILE.finditer(line):
            old = m.group(1)
            if tree.is_old(old) and not PATH.search(line[m.start():m.end() + 8]):
                names, _ = tree.members(old)
                if names != [old]:
                    add(n, "old-name", m.group(0), "the file was a generated pack, removed in 4.0.0, of " + ", ".join(names))
        for m in SCRIPT_TAG.finditer(line):
            old = "drishti-" + m.group(1)
            if tree.is_old(old) and not FILE.search(line):
                names, _ = tree.members(old)
                if names != [old]:
                    add(n, "old-name", m.group(0), "the file was a generated pack, removed in 4.0.0, of " + ", ".join(names))
        for r in (OLD_OPTIONS if OLD_QUICK.search(line) else ()):
            if r["kind"] == "method" and not GRID_FILE.search(text):
                continue                                        # applyTransaction of a graph, a tree or a board: their own method, not the grid's
            for m in r["re"].finditer(line):
                if r["kind"] == "method" and row_model_call(text, line, m.start()):
                    continue                                    # a row model's applyTransaction: the row-model contract keeps its name
                if "valueCols" in line or re.match(r"\s*\(", line[m.end():]) and r["old"] == "aggFunc" or "registerAggFunc" in line:
                    continue                                    # the datasource request's key, the values library's aggFunc(name)
                add(n, "old-option", r["old"], f"write {r['new']} ({renamed.KIND[r['kind']]}); the earlier spelling works until {r['removed']}")
    return out


RECEIVER = re.compile(r"([\w$]+)\s*\.\s*$")


def row_model_call(text: str, line: str, at: int) -> bool:
    """Whether the method at ``at`` is called on a row model (``grid.model.rowModel.applyTransaction``, or a name the file set from
    ``.rowModel``) or defined by one (``applyTransaction(t) {``): the row-model contract was not renamed, only GridModel's methods were."""
    m = RECEIVER.search(line[:at])
    if m is None:                                               # a class method of a row model of the consumer's own: applyTransaction(t) {
        return not line[:at].strip() and bool(re.match(r"[\w$]+\s*\([^)]*\)\s*\{", line[at:]))
    name = m.group(1)
    return name == "rowModel" or bool(re.search(r"(?<![\w$])" + re.escape(name) + r"\s*=\s*[^;,]*\.rowModel\b", text))


GRID_FILE = re.compile(r"createGrid|GridModel|new\s+(?:\w+\.)*Grid\(|<drishti-grid|toGrid\(")
OLD_QUICK = re.compile("|".join(r["old"] for r in renamed.rows()))
OLD_OPTIONS = [dict(r, re=re.compile(r"(?<![\w$])" + r["old"] + r"(?![\w$])")) for r in renamed.rows() if r["kind"] != "request"]   # a request key: sent under both names


def scan(folder: Path, elements: Path = ELEMENTS) -> dict:
    tree = Tree(elements)
    folder = folder.resolve()
    findings: list[dict] = []
    files = 0
    for p in walk(folder):
        try:
            text = p.read_text(encoding="utf-8")
        except (UnicodeDecodeError, OSError):
            continue
        if is_bundle(text[:600]):
            continue
        files += 1
        findings += scan_file(tree, p, p.relative_to(folder).as_posix(), text)
    counts = Counter(f["kind"] for f in findings)
    paths = sorted({f["found"].split(" ")[0] for f in findings if f["kind"] in ("reach-in", "part-entry")})
    return {"folder": str(folder), "files": files, "counts": {k: counts.get(k, 0) for k in KINDS}, "paths": paths, "findings": findings}


def report(res: dict) -> str:
    out = [f"migrate --scan {res['folder']}: {res['files']} text files read, nothing written"]
    for kind in KINDS:
        rows = [f for f in res["findings"] if f["kind"] == kind]
        out.append(f"\n{kind}: {len(rows)}" + (f" ({len({r['found'].split(' ')[0] for r in rows})} distinct)" if rows else ""))
        for r in rows:
            out.append(f"  {r['file']}:{r['line']}  {r['found']}\n      -> {r['advice']}")
    return "\n".join(out) + "\n"


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--scan", metavar="FOLDER", help="report what the folder (a consumer of Elements) must change; edits nothing")
    ap.add_argument("--table", action="store_true", help="print the old-to-new name table")
    ap.add_argument("--elements", help="the elements/ folder to read the names from (default: this project's)")
    ap.add_argument("--json", action="store_true", help="the scan as JSON")
    ap.add_argument("--strict", action="store_true", help="exit 1 when the scan finds a reach-in, a part entry or an old name (the gate before the packs go)")
    a = ap.parse_args(argv)
    el = Path(a.elements).resolve() if a.elements else ELEMENTS
    if a.table:
        sys.stdout.write(table_markdown(Tree(el)) + "\n\nEarlier spellings (5.0.0):\n\n" + renamed.table_markdown() + "\n")
        return 0
    if not a.scan:
        ap.print_usage(sys.stderr)
        return 2
    folder = Path(a.scan)
    if not folder.is_dir():
        print(f"migrate: {folder} is not a folder", file=sys.stderr)
        return 2
    res = scan(folder, el)
    sys.stdout.write(json.dumps(res, indent=2) + "\n" if a.json else report(res))
    return 1 if a.strict and any(res["counts"][k] for k in STRICT_KINDS) else 0


if __name__ == "__main__":
    sys.exit(main())
