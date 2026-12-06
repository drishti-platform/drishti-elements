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
"""Narrow the imports of the fine libraries (3.7.0, package M12).

    python3 tools/elements/narrow.py [--root DIR] [--write]

A fine library (one with no ``legacy`` list) that imports the entry of an old name (``drishti-core``, ``drishti-inputs``, ``drishti-grid`` ...) is rewritten
to import each name from the fine library that holds it, and its ``requires`` follow: the old name is replaced by the libraries actually imported (the
kernel where nothing is imported, since every library stands on it). The home of a name is read from the entries (``export``, ``export { } from``,
``export * from``, followed through other entries), never guessed. Without ``--write`` it prints what it would change and edits nothing. A name with no
home, or one held by two libraries, is reported and stops the run."""
from __future__ import annotations

import argparse
import json
import posixpath
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import guard  # noqa: E402

STAR = re.compile(r"""\bexport\s*\*\s*(?:as\s+(\w+)\s*)?from\s*(['"])([^'"\n]+)\2""")
NAMED_FROM = re.compile(r"""\bexport\s*\{([^}]*)\}\s*from\s*(['"])([^'"\n]+)\2""")
NAMED_LOCAL = re.compile(r"""\bexport\s*\{([^}]*)\}\s*(?!from\b)""")
DECL = re.compile(r"\bexport\s+(?:async\s+)?(?:function\s*\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)")
IMPORT_STMT = re.compile(r"""\b(import|export)(\s*)\{([^}]*)\}(\s*)from(\s*)(['"])([^'"\n]+)\6""")


def _names(spec: str) -> list[tuple[str, str]]:
    out = []
    for part in spec.split(","):
        part = part.strip()
        if part:
            bits = re.split(r"\s+as\s+", part)
            out.append((bits[0].strip(), bits[-1].strip()))
    return out


def exports(path: Path, seen: set | None = None) -> set[str]:
    """Every name the module at ``path`` exports, following the re-exports."""
    seen = seen if seen is not None else set()
    if path in seen or not path.is_file():
        return set()
    seen.add(path)
    text = guard.strip(path.read_text(encoding="utf-8"))
    names = set(DECL.findall(text))
    for m in NAMED_FROM.finditer(text):
        names |= {b for _, b in _names(m.group(1))}
    for m in NAMED_LOCAL.finditer(text):
        names |= {b for _, b in _names(m.group(1))}
    for m in STAR.finditer(text):
        if m.group(1):
            names.add(m.group(1))
        elif m.group(3).startswith("."):
            names |= exports((path.parent / m.group(3)).resolve(), seen) - {"default"}
    return names


def homes(root: Path, libs: dict) -> dict[str, dict[str, set[str]]]:
    """{old name: {name: {fine libraries holding it}}}, for every library with a ``legacy`` list (nested old names flattened)."""
    def fine(n):
        s = libs[n]
        return [x for m in s["legacy"] for x in fine(m)] if s.get("legacy") else [n]
    out = {}
    for old, spec in libs.items():
        if not spec.get("legacy"):
            continue
        table: dict[str, set[str]] = {}
        for f in dict.fromkeys(fine(old)):
            for n in exports(root / "elements" / f / libs[f]["entry"]):
                table.setdefault(n, set()).add(f)
        out[old] = table
    return out


def plan(root: Path):
    libs = guard.libraries(root)
    table = homes(root, libs)
    rewrites: dict[Path, str] = {}
    imported: dict[str, dict[str, set[str]]] = {}      # library -> old name -> fine libraries now imported
    problems: list[str] = []
    for lib, spec in libs.items():
        if spec.get("legacy"):
            continue
        for p in guard.library_sources(root, lib):
            text = p.read_text(encoding="utf-8")

            def sub(m, p=p, lib=lib):
                kw, sp1, body, sp2, sp3, q, path = m.groups()
                if not path.startswith("."):
                    return m.group(0)
                res = posixpath.normpath(posixpath.join(posixpath.dirname(p.relative_to(root / "elements").as_posix()), path))
                parts = res.split("/")
                old = parts[0]
                if old not in table or old == lib:
                    return m.group(0)
                if "/".join(parts[1:]) != libs[old].get("entry"):
                    return m.group(0)
                groups: dict[str, list[str]] = {}
                for src, dst in _names(body):
                    owners = table[old].get(src, set())
                    if len(owners) != 1:
                        problems.append(f"{p.relative_to(root)}: {src} from {old}: {'no home' if not owners else 'held by ' + ', '.join(sorted(owners))}")
                        return m.group(0)
                    owner = next(iter(owners))
                    groups.setdefault(owner, []).append(src if src == dst else f"{src} as {dst}")
                    imported.setdefault(lib, {}).setdefault(old, set()).add(owner)
                lines = []
                for owner, items in groups.items():
                    if owner == lib:
                        problems.append(f"{p.relative_to(root)}: {', '.join(items)} is this library's own (import it from its module)")
                    rel = posixpath.relpath(f"{owner}/{libs[owner]['entry']}", posixpath.dirname(p.relative_to(root / "elements").as_posix()))
                    lines.append(f"{kw}{sp1}{{ {', '.join(items)} }}{sp2}from{sp3}{q}{rel}{q}")
                return (";\n").join(lines)

            new = IMPORT_STMT.sub(sub, text)
            if new != text:
                rewrites[p] = new
    return libs, rewrites, imported, problems


def new_requires(spec: dict, libs: dict, got: dict[str, set[str]]) -> list[str]:
    old_names = {n for n, s in libs.items() if s.get("legacy")}
    out: list[str] = []
    for r in spec.get("requires") or []:
        if r in old_names:
            repl = sorted(got.get(r, set()), key=lambda n: (libs[n].get("indexOrder", 99), n)) or (["drishti-kernel"] if r == "drishti-core" else [])
            out += [x for x in repl if x != spec["name"]]
        else:
            out.append(r)
    return list(dict.fromkeys(out))


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--root", default=str(Path(__file__).resolve().parent.parent.parent))
    ap.add_argument("--write", action="store_true")
    a = ap.parse_args(argv)
    root = Path(a.root)
    libs, rewrites, imported, problems = plan(root)
    for p in problems:
        print("PROBLEM", p)
    if problems:
        return 1
    manifests = {}
    for lib, spec in libs.items():
        if spec.get("legacy"):
            continue
        req = new_requires(spec, libs, imported.get(lib, {}))
        if req != (spec.get("requires") or []):
            manifests[lib] = req
    # an old name's pack must name what its members require from outside it
    def flat(n):
        s = libs[n]
        return [x for m in s["legacy"] for x in flat(m)] if s.get("legacy") else [n]
    for old, spec in libs.items():
        if not spec.get("legacy"):
            continue
        members = set(flat(old))
        extra = []
        for m in members:
            for r in manifests.get(m, libs[m].get("requires") or []):
                if r not in members and r not in (spec.get("requires") or []) and r != old and r not in extra:
                    extra.append(r)
        if extra:
            manifests[old] = list(spec.get("requires") or []) + sorted(extra, key=lambda n: (libs[n].get("indexOrder", 99), n))
    print(f"{len(rewrites)} source files, {len(manifests)} manifests")
    if a.write:
        for p, t in rewrites.items():
            p.write_text(t, encoding="utf-8")
        for lib, req in manifests.items():
            f = root / "elements" / lib / "drishti_library.json"
            j = json.loads(f.read_text(encoding="utf-8"))
            j["requires"] = req
            f.write_text(json.dumps(j, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
