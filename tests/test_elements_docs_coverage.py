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

"""The documentation coverage guard (tools/docs/elements_coverage.py): on a planted tree each rule finds its gap and stays quiet once the gap is
closed; the baseline only shrinks (a new finding is red, a fixed row must leave it); and the repository's own findings are exactly its baseline."""
import json
import re
import sys
from pathlib import Path

import pytest

pytestmark = pytest.mark.static   # a quick file check: the gate runs it

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools" / "docs"))
sys.path.insert(0, str(ROOT / "tools" / "elements"))
import elements_coverage as cov  # noqa: E402
import elements_pages as pages  # noqa: E402

HEAD = "<!--\n  licence header\n-->\n"


def element(**over):
    e = {"tag": "drishti-thing", "library": "drishti-things", "component_class": "Thing", "observed": ["mode"], "read": [], "shadow": False,
         "slots": [], "parts": [], "formAssociated": False, "methods": ["refresh"], "events": ["drishti:change"],
         "attributes": [{"name": "mode", "when": "watched", "type": "string", "typed": True, "default": "", "words": "How it draws.", "option": "mode", "ignored": False},
                        {"name": "label", "when": "read", "type": "string", "typed": False, "default": "", "words": "", "option": "", "ignored": False},
                        {"name": "help", "when": "read", "type": "string", "typed": False, "default": "", "words": "", "option": "", "ignored": True}],
         "fields": {"options": {"access": "read and write", "type": "ThingOptions", "words": "Every option."},
                    "value": {"access": "read and write", "type": "unknown", "words": "read and write"}},
         "method_docs": {"refresh": ""}, "event_docs": {"drishti:change": {"detail": "", "words": ""}},
         "options": {"library": "drishti-things", "typedef": "ThingOptions", "rows": [{"name": "mode", "type": "string", "default": "", "optional": True, "words": ""}]}}
    e.update(over)
    return e


def planted(tmp_path, note=True, page=True, feature=True):
    root = tmp_path / "repo"
    (root / "docs" / "components").mkdir(parents=True)
    (root / "docs" / "features").mkdir(parents=True)
    (root / "tools" / "docs" / "notes" / "components").mkdir(parents=True)
    if page:
        (root / "docs" / "components" / "drishti-thing.md").write_text("# x\n\n```example thing-basic\ncode\n```\n", encoding="utf-8")
    if feature:
        (root / "docs" / "features" / "drishti-helpers.md").write_text("# helpers\n", encoding="utf-8")
    if note:
        (root / "tools" / "docs" / "notes" / "components" / "drishti-thing.md").write_text(HEAD + "Lead.\n\n## When to use\n\nWords.\n", encoding="utf-8")
    return root


DEMO = {"id": "thing", "library": "drishti-things", "title": "Thing", "summary": "",
        "examples": [{"id": "thing-basic", "component": "drishti-thing", "title": "Basic", "coverage": {"attributes": ["mode"], "events": []},
                      "code": {"plain": "x", "react": "", "vue": "", "angular": "", "svelte": ""}}]}
LIBS = {"drishti-things": {"elements": ["drishti-thing"]}, "drishti-helpers": {"elements": []}, "drishti-old": {"elements": [], "legacy": True}}


def test_each_rule_finds_its_gap_on_a_planted_tree(tmp_path):
    root = planted(tmp_path)
    found = cov.findings([element()], [DEMO], LIBS, root)
    assert found == sorted([
        "note-section drishti-thing:Accessibility",
        "attr-words drishti-thing:label", "attr-type drishti-thing:label", "attr-example drishti-thing:label",
        "prop-words drishti-thing:value", "prop-type drishti-thing:value", "method-words drishti-thing:refresh",
        "event-words drishti-thing:drishti:change", "event-detail drishti-thing:drishti:change", "event-example drishti-thing:drishti:change",
        "option-words drishti-thing:mode", "gallery drishti-helpers"]), found
    assert not any(f.endswith(":help") for f in found)                          # an attribute the element ignores needs nothing


def test_missing_pages_notes_examples_and_old_demos_are_found(tmp_path):
    root = planted(tmp_path, note=False, page=False, feature=False)
    old = {"id": "legacy", "library": "drishti-helpers", "title": "Old", "examples": [{"title": "a", "values": {}, "js": "new Helper()"}]}
    bad = {"id": "broken", "library": "drishti-things", "title": "Broken",
           "examples": [{"id": "thing-broken", "component": "drishti-things#Thing", "title": "b", "error": "the writer failed", "code": {}}]}
    found = cov.findings([element()], [old, bad], LIBS, root)
    for row in ("page drishti-thing", "note drishti-thing", "example drishti-thing", "feature-page drishti-helpers", "descriptor legacy",
                "example-error thing-broken", "example-placed legacy-0", "example-placed thing-broken", "example-id docs/components/drishti-thing.md:thing-basic"):
        assert (row in found) == (row != "example-id docs/components/drishti-thing.md:thing-basic"), row
    (root / "docs" / "components" / "drishti-thing.md").write_text("```example nobody\n```\n", encoding="utf-8")
    assert "example-id docs/components/drishti-thing.md:nobody" in cov.findings([element()], [old], LIBS, root)
    assert "gallery drishti-old" not in found and "feature-page drishti-old" not in found   # a legacy library is not counted


def test_closed_gaps_leave_no_finding(tmp_path):
    root = planted(tmp_path)
    (root / "tools" / "docs" / "notes" / "components" / "drishti-thing.md").write_text(
        HEAD + "## When to use\n\nWords.\n\n## Accessibility\n\nA button.\n", encoding="utf-8")
    e = element(attributes=[element()["attributes"][0]], fields={"options": element()["fields"]["options"]}, method_docs={"refresh": "Draws again."},
                event_docs={"drishti:change": {"detail": "ThingChange", "words": "When the value changes."}},
                options={"library": "drishti-things", "typedef": "ThingOptions", "rows": [{"name": "mode", "type": "string", "default": "", "words": "How."}]})
    demo = json.loads(json.dumps(DEMO))
    demo["examples"][0]["coverage"]["events"] = ["drishti:change"]
    helpers = {"id": "helpers", "library": "drishti-helpers", "title": "H", "examples": [{"id": "helpers-a", "component": "drishti-helpers#Helper", "title": "a", "code": {}}]}
    (root / "docs" / "features" / "drishti-helpers.md").write_text("```example helpers-a\nx\n```\n", encoding="utf-8")
    assert cov.findings([e], [demo, helpers], LIBS, root) == []


def test_the_baseline_only_shrinks():
    new, fixed = cov.compare(["a x", "b y"], ["b y", "c z"])
    assert new == ["a x"] and fixed == ["c z"]
    text = cov.baseline_text(["note drishti-a", "note drishti-b", "gallery drishti-c"])
    data = json.loads(text)
    assert data["rules"] == {"note": ["drishti-a", "drishti-b"], "gallery": ["drishti-c"]} and data["counts"] == {"note": 2, "gallery": 1}


def test_the_example_records_take_the_descriptor_json_and_the_older_entries():
    tags = {"drishti-select"}
    new = pages.examples([{"id": "select", "library": "drishti-inputs-core", "title": "Select", "examples": [
        {"id": "select-currencies", "component": "drishti-select", "title": "Currencies", "words": "w", "height": 320,
         "code": {"plain": "p", "react": "r", "vue": "v", "angular": "a", "svelte": "s", "sutra": None},
         "frame": "gallery/drishti_example-frame.html#select-currencies", "coverage": {"attributes": ["label"]}}]}], tags)
    assert new[0]["id"] == "select-currencies" and new[0]["code"] == {"plain": "p", "react": "r", "vue": "v", "angular": "a", "svelte": "s"}
    assert new[0]["frame"].endswith("#select-currencies") and new[0]["component"] == "drishti-select" and new[0]["height"] == 320
    old = pages.examples([{"id": "select", "library": "drishti-inputs-core", "title": "Select", "summary": "s",
                           "examples": [{"title": "a", "values": {}, "js": "const s = new Select(host, {});"}]}], tags, {"Select": "drishti-select"})
    assert old[0]["id"] == "select-0" and old[0]["component"] == "drishti-select" and old[0]["code"]["plain"].startswith("const s")
    cls = pages.examples([{"id": "spark", "library": "drishti-chart-core", "title": "S", "examples": [
        {"id": "spark-a", "component": "drishti-chart-kinds#Sparkline", "title": "a", "code": {"plain": "x"}}]}], tags)
    assert cls[0]["library"] == "drishti-chart-kinds"


def test_the_repository_findings_are_its_baseline():
    """The gate line (tools/gates.yaml, docs-coverage): today's findings equal tests/docs_coverage_baseline.json."""
    assert cov.main(["--check"]) == 0


def test_the_element_words_come_from_an_element_block_and_type_the_kits(tmp_path):
    """tools/elements/custom_elements.py reads an ``@element <tag>`` JSDoc block (the lead, @fires with the detail type, @attr, @prop, @method);
    tools/elements/kits.py types the kits' handlers with each @fires type."""
    import custom_elements
    import kits
    src = tmp_path / "elements" / "drishti-things" / "src"
    src.mkdir(parents=True)
    (src / "drishti_thing.js").write_text("export class Thing {}\n\n/**\n * A thing that picks.\n * @element drishti-thing\n"
                                          " * @fires drishti:change {{ value: string, at: number }} When the value changes;\n *   detail.value is the new value.\n"
                                          " * @fires drishti:open {null} When the list opens.\n * @attr label {string} The words beside it.\n"
                                          " * @prop value The value picked.\n * @method refresh Draws again.\n */\n", encoding="utf-8")
    a = custom_elements.anchors(tmp_path)["drishti-thing"]
    assert a["lead"] == "A thing that picks." and a["where"] == ["elements/drishti-things/src/drishti_thing.js"]
    assert a["fires"]["drishti:change"] == {"detail": "{ value: string, at: number }", "words": "When the value changes; detail.value is the new value."}
    assert a["fires"]["drishti:open"]["detail"] == "null" and a["attr"] == {"label": "The words beside it."} and a["attr_type"] == {"label": "string"}
    assert a["prop"] == {"value": "The value picked."} and a["method"] == {"refresh": "Draws again."}
    row = {"tag": "drishti-thing", "name": "DrishtiThing", "library": "drishti-inputs-core", "attributes": [], "properties": [], "methods": [],
           "events": ["drishti:change", "drishti:open"], "details": {"drishti:change": "{ value: string }", "drishti:open": "null"}}
    assert "  'drishti:change': { value: string };" in kits.element_types([row])
    assert "  onChange?: KitHandler<DrishtiThingEvents['drishti:change']>;" in kits.react_types([row])
    assert "readonly drishtiOpen: EventEmitter<DrishtiThingEvents['drishti:open']>;" in kits.angular_types([row])
    plain = dict(row, details={})
    assert "onChange?: KitHandler;" in kits.react_types([plain]) and "Events" not in kits.element_types([plain]).split("KitHandler<D")[1]


def test_every_link_into_a_heading_from_a_component_or_feature_page_lands():
    """A link with a fragment (in the page, or into a library's reference) names a heading that is there, with the docs site's anchors."""
    sys.path.insert(0, str(ROOT / "tools" / "docs"))
    import render_site

    def anchors(path):
        r = render_site.Renderer.__new__(render_site.Renderer)
        r._slugs, fenced, out = {}, False, set()
        for line in path.read_text(encoding="utf-8").splitlines():
            if line.startswith("```"):
                fenced = not fenced
            elif not fenced and (m := re.match(r"#{1,6} +(.*)", line)):
                out.add(r.slug(m[1].strip()))
        return out

    seen, broken = {}, []
    for page in sorted((ROOT / "docs" / "components").glob("*.md")) + sorted((ROOT / "docs" / "features").glob("*.md")):
        for target, anchor in re.findall(r"\]\(([^()\s#]*)#([^()\s]*)\)", page.read_text(encoding="utf-8")):
            if "://" in target:
                continue
            to = (page.parent / target).resolve() if target else page
            if to.suffix == ".md":
                if anchor not in seen.setdefault(to, anchors(to)):
                    broken.append(f"{page.name}: {target}#{anchor}")
    assert seen and not broken, broken[:20]
