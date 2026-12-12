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
"""The move proof of the modularization (3.7.0): a move was a move.

    python3 tools/elements/moved.py --against v3.6.0 [--tree DIR] [--allow PATH ...] [--allow-file FILE]
    python3 tools/elements/moved.py --against tests/baseline_v3_6_0/bodies.json      # the recorded hashes instead of a git ref
    python3 tools/elements/moved.py --record FILE                                    # write this tree's hashes (baseline.py does it)

Every module ``elements/<library>/src/*.js`` of the reference has a **body**: its text without the licence header, without its
``import`` lines and without its export lines (``export { ... }``, ``export ... from``, ``export *``; the word ``export`` before a
declaration), and with its end trimmed. Comments, blank lines and spaces stay: a body is compared byte for byte. The proof: each body of
the reference exists, identical, in some module of the tree being checked (a module may have moved to another file or another library,
and may have been joined with others only through the allow-list). ``--allow`` names the reference's modules (``elements/<library>/src/<file>``)
the package is permitted to change or split; each is listed in the package's changes, and the list only shrinks. Exit 0: every body
found; 1: bodies missing (listed, with the module they came from); 2: usage."""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
NAME = r"[A-Za-z_$][\w$]*"
IMPORT = re.compile(r"^import\s+(\{[^}]*\}|\*\s+as\s+" + NAME + r")\s+from\s+(['\"])([^'\"]+)\2\s*;?[ \t]*\n?", re.M)
EXPORT_LIST = re.compile(r"^export\s*\{([^}]*)\}\s*(?:from\s*(['\"])([^'\"]+)\2)?\s*;?[ \t]*\n?", re.M)
EXPORT_STAR = re.compile(r"^export\s*\*\s*from\s*(['\"])([^'\"]+)\1\s*;?[ \t]*\n?", re.M)
EXPORT_DECL = re.compile(r"^export (?=(?:async\s+)?function\*?\s|class\s|const\s)", re.M)
HEADER = re.compile(r"\A/\*\n( \*[^\n]*\n)+? \*/\n")
GLOB = "elements/*/src/*.js"


def body(text: str) -> str:
    """A module's body: see the module's description."""
    text = text.replace("\r\n", "\n")
    text = HEADER.sub("", text, count=1)
    for rx in (IMPORT, EXPORT_LIST, EXPORT_STAR):
        text = rx.sub("", text)
    text = EXPORT_DECL.sub("", text)
    return text.strip("\n")


def digest(text: str) -> str:
    return hashlib.sha256(body(text).encode("utf-8")).hexdigest()


def bodies_of_tree(tree: Path) -> dict[str, str]:
    """Module path (relative, posix) -> body hash, for every module of a folder tree."""
    return {f.relative_to(tree).as_posix(): digest(f.read_text(encoding="utf-8")) for f in sorted(tree.glob(GLOB))}


def bodies_of_ref(ref: str, repo: Path = ROOT) -> dict[str, str]:
    names = subprocess.run(["git", "-C", str(repo), "ls-tree", "-r", "--name-only", ref, "--", "elements"], capture_output=True, text=True, check=True).stdout.split("\n")
    out = {}
    for n in sorted(x for x in names if re.fullmatch(r"elements/[^/]+/src/[^/]+\.js", x)):
        text = subprocess.run(["git", "-C", str(repo), "show", f"{ref}:{n}"], capture_output=True, check=True).stdout.decode("utf-8")
        out[n] = digest(text)
    return out


def reference(against: str, repo: Path = ROOT) -> dict[str, str]:
    p = Path(against)
    if p.suffix == ".json" and p.is_file():
        return json.loads(p.read_text(encoding="utf-8"))
    return bodies_of_ref(against, repo)


def missing(reference_bodies: dict[str, str], tree_bodies: dict[str, str], allow: set[str] = frozenset()) -> list[str]:
    """The reference modules whose body is nowhere in the tree and that the package may not change, sorted."""
    have = set(tree_bodies.values())
    return sorted(m for m, h in reference_bodies.items() if h not in have and m not in allow)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--against", help="a git ref (v3.6.0) or a bodies.json recorded by baseline.py")
    ap.add_argument("--tree", default=str(ROOT), help="the folder holding elements/ (default: this repository)")
    ap.add_argument("--allow", nargs="*", default=[], help="reference modules this package may change")
    ap.add_argument("--allow-file", help="a text file of allowed modules, one per line (# comments)")
    ap.add_argument("--allow-dir", help="a folder of such files (*.txt): one per package, so that packages never conflict")
    ap.add_argument("--record", help="write this tree's module hashes to a JSON file and stop")
    a = ap.parse_args(argv)
    tree = Path(a.tree)
    if a.record:
        Path(a.record).write_text(json.dumps(bodies_of_tree(tree), indent=1, sort_keys=True) + "\n", encoding="utf-8")
        return 0
    if not a.against:
        ap.print_usage(sys.stderr)
        return 2
    allow = set(a.allow)
    if a.allow_file:
        allow |= {ln.split("#")[0].strip() for ln in Path(a.allow_file).read_text(encoding="utf-8").splitlines() if ln.split("#")[0].strip()}
    ref = reference(a.against)
    if a.allow_dir and Path(a.allow_dir).is_dir():
        for f in sorted(Path(a.allow_dir).glob("*.txt")):
            allow |= {ln.split("#")[0].strip() for ln in f.read_text(encoding="utf-8").splitlines() if ln.split("#")[0].strip()}
    lost = missing(ref, bodies_of_tree(tree), allow)
    if lost:
        print(f"moved: {len(lost)} of {len(ref)} module bodies of {a.against} are not in {tree}:", file=sys.stderr)
        for m in lost:
            print("  " + m, file=sys.stderr)
        return 1
    print(f"moved: all {len(ref)} module bodies of {a.against} are in {tree}" + (f" ({len(allow)} allowed to change)" if allow else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())
