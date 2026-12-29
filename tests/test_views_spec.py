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


"""drishti-views' specification (a quick file check): the ViewModel schema is a byte-for-byte copy of drishti-rachana's
spec/1/viewmodel.schema.json whose hash is its pin (and, when a drishti-rachana checkout sits beside this project, the pin is that file's
hash: one contract, one home, decision N3); the compact form the validator reads is current; the generator refuses a schema keyword
the validator does not implement, so the schema cannot outgrow its validator; the vectors name only views and frames, with stable ids;
the budgets file names every budget the tests read."""
import hashlib
import importlib.util
import json
import re
import subprocess
import sys
from pathlib import Path

import pytest

from conftest import ROOT
sys.path.insert(0, str(ROOT / "tests" / "support"))
from pinned_rachana import git_source  # noqa: E402

pytestmark = pytest.mark.static

SPEC = ROOT / "elements" / "drishti-views-spec" / "spec"
FIRE = ROOT / "tests" / "support" / "fire_cases.json"


def _git(*args: str) -> bytes:
    """Rachana's objects at a named commit or ref, never the files of whatever branch the sibling checkout has out."""
    return subprocess.run(["git", "-C", str(git_source()), *args], capture_output=True, check=True).stdout


def _fire_hash(rev: str) -> str:
    h = hashlib.sha256()
    for name in sorted(n for n in _git("ls-tree", "--name-only", rev, "conformance/1/fire/").decode().split() if n.endswith(".yaml")):
        h.update(name.rsplit("/", 1)[1].encode() + b"\0")
        h.update(_git("show", f"{rev}:{name}"))
    return h.hexdigest()


def _gen():
    spec = importlib.util.spec_from_file_location("drishti_views_gen", ROOT / "tools" / "views" / "gen.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_the_copy_is_the_pinned_specification_and_the_compact_form_is_current(capsys):
    pin = json.loads((SPEC / "drishti_viewmodel.pin.json").read_text(encoding="utf-8"))
    assert hashlib.sha256((SPEC / "drishti_viewmodel.schema.json").read_bytes()).hexdigest() == pin["sha256"]
    assert _gen().main(["--check"]) == 0, capsys.readouterr()


def test_the_pin_is_the_hash_of_the_specification_at_the_pinned_commit():
    """By the commit the pin names, never by the files of the branch the sibling checkout happens to have out."""
    pin = json.loads((SPEC / "drishti_viewmodel.pin.json").read_text(encoding="utf-8"))
    assert pin.get("commit"), "the pin names no drishti-rachana commit: python3 tools/views/gen.py --sync DIR --commit <hash>"
    got = _git("show", f"{pin['commit']}:spec/1/viewmodel.schema.json")
    assert hashlib.sha256(got).hexdigest() == pin["sha256"], (
        "the pin is not the schema at its commit " + pin["commit"] + ": python3 tools/views/gen.py --sync " + "<drishti-rachana checkout>" + " --commit <hash>")


def test_the_pinned_contract_is_the_one_the_schema_at_its_commit_says_and_the_sources_name_no_newer_one():
    """The pin's own words must be true: the contract it names is the x-contract of the schema at its commit, and no library source cites a member of
    a contract newer than the pin (``contract 1.6 Grid.rowModel``) or a Type.member the pinned schema does not have. A pin left behind the code
    that reads a newer contract fails here, whatever checkout sits beside the project."""
    pin = json.loads((SPEC / "drishti_viewmodel.pin.json").read_text(encoding="utf-8"))
    at_commit = json.loads(_git("show", f"{pin['commit']}:spec/1/viewmodel.schema.json"))
    assert str(at_commit["x-contract"]) == pin["contract"], (
        f"the pin says contract {pin['contract']}, the schema at {pin['commit']} says {at_commit['x-contract']}: python3 tools/views/gen.py --sync <drishti-rachana checkout> --commit <hash>")
    defs = at_commit["$defs"]
    mine = tuple(int(x) for x in pin["contract"].split("."))
    bad = []
    for f in sorted((ROOT / "elements").glob("*/src/*.js")):
        for m in re.finditer(r"contract (\d+)\.(\d+) (\w+)\.(\w+)", f.read_text(encoding="utf-8")):
            ver, typ, member = (int(m[1]), int(m[2])), m[3], m[4]
            if ver > mine:
                bad.append(f"{f.name}: names contract {m[1]}.{m[2]} {typ}.{member}, the pin is {pin['contract']}")
            elif typ in defs and member not in defs[typ].get("properties", {}):
                bad.append(f"{f.name}: names {typ}.{member}, which the pinned schema does not have")
    assert not bad, "\n".join(bad)


def test_the_copy_has_every_field_the_painters_read_of_a_live_reference():
    """A copy equal to its (old) pin is green; this fails when the copy is older than what the grid edit UI reads (LiveRef.edit)."""
    schema = json.loads((SPEC / "drishti_viewmodel.schema.json").read_text(encoding="utf-8"))
    found = []

    def walk(node):
        if isinstance(node, dict):
            props = node.get("properties")
            if isinstance(props, dict) and {"edit", "top", "filter"} <= set(props):
                found.append(props["edit"])
            for v in node.values():
                walk(v)
        elif isinstance(node, list):
            for v in node:
                walk(v)
    walk(schema)
    assert found, "no live reference in the copied ViewModel schema carries `edit`: python3 tools/views/gen.py --sync <drishti-rachana checkout> --commit <hash>"


def test_the_fire_cases_fixture_names_the_rachana_commit_and_the_hash_it_was_made_from():
    fx = json.loads(FIRE.read_text(encoding="utf-8"))
    assert fx.get("commit") and len(fx.get("sha256", "")) == 64 and fx["cases"], (
        "tests/support/fire_cases.json has no pin: node tools/views/fire_fixture.mjs --pin <drishti-rachana commit>")


def test_the_fire_cases_fixture_is_the_cases_at_its_pinned_commit():
    """Only the pinned commit is compared, never a moving branch: moving the pin is one deliberate command."""
    fx = json.loads(FIRE.read_text(encoding="utf-8"))
    assert _fire_hash(fx["commit"]) == fx["sha256"], (
        "the fire cases at the pinned drishti-rachana commit " + fx["commit"] + " differ from tests/support/fire_cases.json: regenerate it with "
        "`node tools/views/fire_fixture.mjs --pin <commit>` (the pinned commit again, or the new one) and commit the fixture")


def test_a_keyword_the_validator_does_not_implement_is_refused():
    gen = _gen()
    with pytest.raises(gen.SpecError, match="unevaluatedProperties"):
        gen.compact({"$defs": {"A": {"type": "object", "unevaluatedProperties": False}}})
    assert gen.compact({"properties": {"description": {"type": "string", "description": "a field named like an annotation"}}}) == {
        "properties": {"description": {"type": "string"}}}


def test_the_vectors_have_stable_ids_and_the_budgets_are_named():
    vectors = json.loads((SPEC / "drishti_vectors.json").read_text(encoding="utf-8"))
    ids = [v["id"] for v in vectors["views"]] + [f["id"] for f in vectors["frames"]]
    assert len(ids) == len(set(ids))
    assert all(set(v) == {"id", "about", "view", "expect"} for v in vectors["views"])
    assert all(set(f) == {"id", "about", "frame", "expect"} for f in vectors["frames"])
    budget = json.loads((ROOT / "tests" / "views_budget.json").read_text(encoding="utf-8"))
    assert {"calibration-ms", "first-paint-ms", "ready-ms", "patch-apply-ms", "patch-to-pixel-p99-ms", "validate-200kb-ms"} <= set(budget)


def test_the_copy_is_contract_1_9_and_names_everything_the_pages_part_paints():
    """Contract 1.9 (the seven grid layout words of Rachana 1.9 under their new names; 1.8: the pin of A4b; its looks, a map's drill, a box's outliers and count are in the copy; 1.7: 1.5 is Sutra level 1.4, part A; 1.6 adds Grid.rowModel and the feed members; 1.7 adds interact, asOf, entry, a control's page and the chart types and keys of DataChart): the kinds, the whole-page state, the page arguments, the row actions, a cell's sub, the icons and the timeline's words."""
    schema = json.loads((SPEC / "drishti_viewmodel.schema.json").read_text(encoding="utf-8"))
    d = schema["$defs"]
    assert schema["x-contract"] == "1.9" and json.loads((SPEC / "drishti_viewmodel.pin.json").read_text(encoding="utf-8"))["contract"] == "1.9"
    assert {"showWhen", "fixedPlace", "fixedPin"} <= set(d["GridColumn"]["properties"]) and {"filterRow", "statusItems", "sidePanel", "grandTotalAt"} <= set(d["Grid"]["properties"])
    assert {"secondary", "split", "highlight", "toneBy", "selected"} <= set(d["DataChart"]["properties"]) and {"combo", "funnel", "box", "calendar"} <= set(d["DataChart"]["properties"]["type"]["enum"])
    assert all(f'"{w}"' in json.dumps(d) for w in ("rowModel", "feed", "everyMs", "tail", "flash", "FeedState"))
    assert {"group", "prose", "image", "alert"} <= set(d["PanelView"]["properties"]["kind"]["enum"])
    assert {"pageState", "args"} <= set(d["ViewModel"]["properties"])
    assert "actions" in d["Row"]["properties"] and "sub" in d["Cell"]["properties"] and "moreLabel" in d["Timeline"]["properties"]
    assert all("icon" in d[n]["properties"] for n in ("PanelView", "ActionView", "Tab", "Alert"))
    assert set(d["Block"]["properties"]["is"]["enum"]) == {"heading", "para", "list", "code", "quote", "table", "rule", "image"}
    assert {"em", "strong", "strike", "code", "br", "href", "route", "image"} <= set(d["Span"]["properties"])
    assert {"route", "args", "target", "anchor"} == set(d["RouteRef"]["properties"])


def test_the_validator_accepts_a_contract_1_5_view_of_every_new_kind(tmp_path):
    """The pinned 1.5 schema and the validator of the browser bundle agree on a view that uses each new kind and field (Node, no browser)."""
    import shutil
    node = shutil.which("node")
    assert node, "Node is a prerequisite of the Elements tests"
    view = {"ref": {"kind": "page", "id": "x"}, "title": {"pill": "P", "id": "x"}, "strip": [], "keys": [], "provenance": {"source": "t", "fetchedAt": "2026-01-01T00:00:00Z"}, "timings": {}, "contract": "1.5",
            "pageState": {"is": "denied", "tone": "bad", "text": "No"}, "args": [{"id": "q", "value": None, "given": False, "reads": []}], "panels": []}
    script = ("const V = require(process.argv[1]); const r = V.validate(V.complete(JSON.parse(process.argv[2]), 'ViewModel')); console.log(JSON.stringify(r.issues.filter((i) => i.level === 'error').map((i) => i.path + ' ' + i.message)));")
    out = subprocess.run([node, "-e", script, str(ROOT / "elements" / "drishti-views-spec" / "drishti_views_spec.js"), json.dumps(view)], capture_output=True, text=True, check=True, cwd=tmp_path)
    assert json.loads(out.stdout) == [], out.stdout
