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
"""One class name, one part: no class is defined in the style sheets of two libraries (parts) unless it is listed, with its libraries, in
tests/css_shared_classes.json. The list is a ratchet: a new shared class fails, a library joining a shared class fails, and an entry
that is no longer shared fails until it is removed. (Elements 3.9.0 let the designer graph define `.dg-head {display:flex}` beside
the grid's `dg-` classes: the grid's two heading rows lay side by side. The graph's classes are `dgn-` since 4.0.1.)

A class is *defined* when it appears in a selector. The harness and bench pages of a library (drishti_harness.css, drishti_bench.css)
are not part of a pack and are left out, and so is the sandbox's frame sheet (elements/drishti-sandbox/frame/: it styles only the sandboxed
frame's own document, its dr-* classes are the render vocabulary's, contract 1.0, and no page loads it); a style sheet no library lists
counts for the library of its folder."""
import collections
import json
import re
from pathlib import Path

import pytest

from conftest import ROOT

pytestmark = pytest.mark.static

SHARED = ROOT / "tests" / "css_shared_classes.json"
FRAME_DOCUMENT = "elements/drishti-sandbox/frame/"   # the sandboxed frame document's own sheet: never in a page
COMMENT = re.compile(r"/\*.*?\*/", re.S)
CLASS = re.compile(r"\.(-?[_a-zA-Z][\w-]*)")


def defined_classes(text):
    """The class names a style sheet's selectors name (at-rule prologues and attribute selectors left out)."""
    found = set()
    for m in re.finditer(r"([^{};]*)\{", COMMENT.sub("", text)):
        selector = m.group(1).strip()
        if not selector.startswith("@"):
            found.update(CLASS.findall(re.sub(r"\[[^\]]*\]", "", selector)))
    return found


def parts_by_class():
    """class name -> the set of libraries whose style sheets define it."""
    libraries = json.loads((ROOT / "elements" / "drishti_elements.json").read_text(encoding="utf-8"))["libraries"]
    owner = collections.defaultdict(set)
    for library, entry in libraries.items():
        for css in entry.get("css", []):
            owner[css].add(library)
    sheets = sorted(set(p.relative_to(ROOT).as_posix() for p in list((ROOT / "css").glob("*.css")) + list((ROOT / "elements").glob("*/**/*.css"))))
    parts = collections.defaultdict(set)
    for sheet in sheets:
        if sheet.endswith(("drishti_harness.css", "drishti_bench.css")) or sheet.startswith(FRAME_DOCUMENT):
            continue
        libs = owner.get(sheet) or {sheet.split("/")[1] if sheet.startswith("elements/") else sheet}
        for name in defined_classes((ROOT / sheet).read_text(encoding="utf-8")):
            parts[name] |= libs
    return parts


def test_a_class_name_is_defined_in_one_part_only():
    shared = {name: sorted(libs) for name, libs in parts_by_class().items() if len(libs) > 1}
    known = json.loads(SHARED.read_text(encoding="utf-8"))["classes"]
    new = {n: libs for n, libs in shared.items() if known.get(n) != libs}
    gone = sorted(n for n in known if n not in shared)
    assert not new, ("a class name is defined in the style sheets of two libraries (the grid's heading rows broke this way in 3.9.0): "
                     "give the second library its own prefix, or, only for a deliberate split of one family, list it in "
                     f"tests/css_shared_classes.json: {json.dumps(new, indent=1)}")
    assert not gone, f"these classes are no longer shared: remove them from tests/css_shared_classes.json: {gone}"


def test_the_graph_does_not_use_the_grids_prefix():
    graph = [p for p in (ROOT / "elements" / "drishti-designer-graph").rglob("*") if p.suffix in (".css", ".js") and "dist" not in p.parts]
    assert graph
    assert not [p.name for p in graph if re.search(r"(?<![\w-])dg-[a-z]", p.read_text(encoding="utf-8"))], "the designer graph's classes are dgn-, not the grid's dg-"
