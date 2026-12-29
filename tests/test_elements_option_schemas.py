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
"""The option schemas and kind manifests of the custom elements (tools/elements/option_schemas): current with the code, the same bytes
on a second run, typed (at least 85 % of each element's options, the rest flagged and never offered as an option), and complete: a
stable element that has neither a schema nor a place in the pending list fails, so a new stable element cannot ship without one."""
import json
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools" / "elements" / "option_schemas"))
import option_schemas as OS  # noqa: E402

TYPED_FLOOR = 0.85          # the least share of an element's options typed


@pytest.fixture(scope="module")
def built():
    return OS.build()


@pytest.mark.static
def test_files_are_what_the_code_says(built):
    files, _ = built
    stale = [str(p.relative_to(ROOT)) for p, b in files.items() if not p.is_file() or p.read_bytes() != b]
    assert not stale, "run python3 tools/elements/option_schemas/option_schemas.py --write: " + ", ".join(stale)
    have = {p for p in (ROOT / "elements").glob(f"*/{OS.SCHEMA_FILE}")}
    assert not (have - set(files)), "a schema file no element of rules.json makes: " + ", ".join(str(p) for p in sorted(have - set(files)))


@pytest.mark.static
def test_a_second_run_gives_the_same_bytes(built):
    again, _ = OS.build()
    assert {str(k): v for k, v in again.items()} == {str(k): v for k, v in built[0].items()}


@pytest.mark.static
def test_every_stable_element_has_a_schema_or_is_pending():
    rules = OS.RULES
    stable = sorted(e["tag"] for e in OS.CE.elements(words=False) if OS.stability_of(e["library"]) == "stable")
    listed = set(rules["elements"]) | set(rules.get("pending", []))
    missing = [t for t in stable if t not in listed]
    assert not missing, ("a stable element without an option schema: " + ", ".join(missing)
                         + " (write its schema: add it to rules.json elements and run option_schemas.py --write)")
    assert not set(rules["elements"]) & set(rules.get("pending", [])), "an element both done and pending"
    gone = [t for t in rules.get("pending", []) if t not in stable]
    assert not gone, "pending lists an element that is not stable (or gone): " + ", ".join(gone)


@pytest.mark.static
def test_typed_share_and_classes(built):
    _, reports = built
    m = OS.measure(reports)
    low = {t: f"{v['share']:.0%}" for t, v in m["elements"].items() if v["share"] < TYPED_FLOOR}
    assert not low, f"elements below {TYPED_FLOOR:.0%} typed: {low}"
    for tag, rep in reports.items():
        for name, r in rep.items():
            assert r["class"] in OS.CLASSES, f"{tag}.{name}: class {r['class']}"


@pytest.mark.static
def test_manifests_follow_the_offer_rule():
    kinds = json.loads(OS.KINDS_FILE.read_text(encoding="utf-8"))["kinds"]
    assert [k["kind"] for k in kinds] == sorted(k["kind"] for k in kinds)
    for k in kinds:
        assert k["genui"] in ("offered", "not-offered")
        if k["genui"] == "offered":
            assert k["stability"] == "stable", k["kind"]
            assert k["tag"] not in OS.RULES["never_offered"], k["kind"]
            for name, o in k["options"].items():
                assert not (o.get("required") and (o["class"] == "code-only" or o.get("untyped"))), f"{k['kind']}.{name}"
        else:
            assert k.get("genuiWhy"), k["kind"] + ": a kind not offered says why"
        for name, o in k["options"].items():
            assert (o["type"] == "code") == (o["class"] == "code-only"), f"{k['kind']}.{name}"


@pytest.mark.static
def test_finish_files_name_real_elements():
    for f in sorted(OS.FINISH.glob("*.json")):
        json.loads(f.read_text(encoding="utf-8"))
        if f.stem.startswith("_"):
            continue
        assert f.stem in OS.RULES["elements"], f"{f.name}: no element of rules.json has this finish file"
