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
"""Drishti Elements (elements/), the quick file checks of the gate: the bundles and generated modules current (tools/elements/build.py
--check), the API reference current and every public symbol typed (tools/docs/elements_api.py --check), both run in this process, and our
file names prefixed. The libraries' unit tests in Node and the exported workbook: test_elements_node.py (they start Node)."""
import importlib.util
import json
import re
import sys

import pytest

from conftest import ROOT

pytestmark = pytest.mark.static   # a quick file check: the drill's gate runs it

ELEMENTS = ROOT / "elements"


def _tool(name, path):
    spec = importlib.util.spec_from_file_location(name, ROOT / path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_the_bundles_and_generated_modules_are_current(capsys):
    rc = _tool("drishti_elements_build", "tools/elements/build.py").main(["--check"])
    assert rc == 0, capsys.readouterr()


def test_the_api_reference_is_current_and_every_public_symbol_is_typed(capsys):
    rc = _tool("drishti_elements_api", "tools/docs/elements_api.py").main(["--check"])
    assert rc == 0, capsys.readouterr()


def test_every_file_of_ours_is_prefixed_and_every_library_is_in_the_manifest():
    manifest = json.loads((ELEMENTS / "drishti_elements.json").read_text(encoding="utf-8"))
    for p in ELEMENTS.rglob("*"):
        if p.is_file():
            assert p.name.startswith("drishti_"), f"{p.relative_to(ELEMENTS)}: our static files are named drishti_<name>"
    libraries = {p.name for p in ELEMENTS.iterdir() if p.is_dir()}
    assert libraries == set(manifest["libraries"]), "every folder is a library of the manifest, and every library has its folder"
    for name, spec in manifest["libraries"].items():
        assert (ELEMENTS / name / spec["entry"]).is_file()
        for css in spec.get("css", []):
            assert (ROOT / css).is_file(), f"{name} needs {css}"


def test_every_component_page_lists_the_events_of_its_manifest():
    """The Events table of docs/components/<tag>.md has a row for every event of the element's manifest, and no row the manifest does not have
    unless the element's own code sends it."""
    sys.path.insert(0, str(ROOT / "tools" / "elements"))
    import custom_elements
    sent = {e["tag"]: set(e["events"]) for e in custom_elements.elements(words=False)}
    wrong = {}
    for kind in json.loads((ELEMENTS / "drishti_kinds.json").read_text(encoding="utf-8"))["kinds"]:
        page = (ROOT / "docs" / "components" / f"{kind['tag']}.md").read_text(encoding="utf-8")
        table = page.split("\n### Events\n", 1)[1].split("\n### Methods\n", 1)[0]
        rows = set(re.findall(r"^\| `([^`]+)`", table, re.M))
        want = {e["dom"] for e in kind["eventDetail"].values()}
        missing, extra = want - rows, {r for r in rows - want - sent.get(kind["tag"], set())}
        extra |= {r for r in rows if "<name>" in r and any(w.startswith(r.split("<")[0]) for w in want)}
        if missing or extra:
            wrong[kind["tag"]] = {"missing": sorted(missing), "extra": sorted(extra)}
    assert not wrong, f"component pages and manifest disagree on events (python3 tools/docs/elements_api.py): {wrong}"


#: The size of one Elements module: a module over it is split by what it does, never trimmed of its comments.
MODULE_LINES = 2500


def test_every_elements_module_stays_under_the_line_cap():
    over = [f"{p.relative_to(ELEMENTS)}: {n} lines" for p in sorted(ELEMENTS.glob("*/src/*.js"))
            if (n := len(p.read_text(encoding="utf-8").splitlines())) > MODULE_LINES]
    assert not over, f"Elements modules over {MODULE_LINES} lines (split them by what they do): {over}"
