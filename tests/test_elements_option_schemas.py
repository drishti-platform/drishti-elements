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
import re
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
def test_the_generator_alone_types_85_percent_of_each_element_or_says_why():
    _, alone = OS.build(finish=False)
    m = OS.measure(alone)
    named = OS.RULES.get("below_floor", {})
    low = {t: f"{v['share']:.1%}" for t, v in m["elements"].items() if v["share"] < TYPED_FLOOR and t not in named}
    assert not low, f"below {TYPED_FLOOR:.0%} from the generator alone (write the shapes as JSDoc typedefs at the source): {low}"
    stale = [t for t in named if t in m["elements"] and m["elements"][t]["share"] >= TYPED_FLOOR]
    assert not stale, "below_floor names an element that is above the floor now: take it out of rules.json: " + ", ".join(stale)


@pytest.mark.static
def test_the_finish_files_stay_under_their_ceiling():
    ceiling = OS.RULES.get("finish_ceiling", {})
    over = {t: (OS.finish_overrides(t), ceiling.get(t, 0)) for t in OS.RULES["elements"] if OS.finish_overrides(t) > ceiling.get(t, 0)}
    assert not over, f"a finish file writes more shapes than its ceiling (write them as JSDoc typedefs at the source): {over}"


@pytest.mark.static
def test_every_event_detail_of_an_offered_kind_is_typed():
    kinds = json.loads(OS.KINDS_FILE.read_text(encoding="utf-8"))["kinds"]
    bad = {f"{k['kind']}.{e}": d["untyped"] for k in kinds if k["genui"] == "offered" for e, d in k["eventDetail"].items() if d.get("untyped")}
    assert not bad, f"event details left open (a @fires record type at the source, or a loose mark): {bad}"
    for k in kinds:
        for src in [OS.RULES.get("event_sources", {}).get(k["tag"])] if k["tag"] in OS.RULES.get("event_sources", {}) else []:
            text = (ROOT / src["file"]).read_text(encoding="utf-8")
            names = re.findall(r"'([A-Za-z]+)'", re.search(src["const"] + r" = Object\.freeze\(\[([^\]]*)\]", text).group(1))
            missing = [n for n in (re.sub(r"[A-Z]", lambda c: "-" + c.group(0).lower(), x) for x in names) if n not in k["events"]]
            assert not missing, f"{k['kind']} sends events its manifest does not offer: {missing}"


@pytest.mark.static
def test_the_cases_file_names_real_kinds_and_frozen_codes():
    doc = json.loads((ROOT / "tests" / "elements" / "option_schema_cases.json").read_text(encoding="utf-8"))
    kinds = {k["kind"] for k in json.loads(OS.KINDS_FILE.read_text(encoding="utf-8"))["kinds"]}
    assert doc["schemaSubset"] == OS.SCHEMA_SUBSET
    assert doc["codes"] == ["unknown", "code-only", "untyped", "data", "required", "type", "value", "range", "pattern", "deep", "code"]
    for c in doc["cases"]:
        assert c["kind"] in kinds, c["name"]
        assert all(e.split(" ")[0] in doc["codes"] for e in c["expect"]), c["name"]


@pytest.mark.static
def test_the_written_schemas_keep_to_subset_1(built):
    files, _ = built
    for p, b in files.items():
        if p != OS.KINDS_FILE:
            OS.check_subset(json.loads(b), str(p.relative_to(ROOT)))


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


def _kinds() -> dict:
    return {k["kind"]: k for k in json.loads(OS.KINDS_FILE.read_text(encoding="utf-8"))["kinds"]}


def _schema(kind: dict) -> dict:
    return json.loads((OS.KINDS_FILE.parent / kind["schema"].split("#")[0]).read_text(encoding="utf-8"))


@pytest.mark.static
def test_every_kind_never_offered_names_what_to_write_instead():
    """Gate GA B1: el.view, el.shell and el.inert carry `use`, so a hand-written Sutra that places one is refused with the Core way."""
    kinds = _kinds()
    for tag in OS.RULES["never_offered"]:
        k = next(v for v in kinds.values() if v["tag"] == tag)
        assert k["genui"] == "not-offered" and k.get("use"), tag


@pytest.mark.static
def test_the_inputs_bind_their_value():
    """Gate GA B3 and B4: number, slider, switch and button give their value through a typed change and @bind; date-range and filter-bar
    bind the whole detail (`.`)."""
    kinds = _kinds()
    want = {"el.number": ("value", "value"), "el.slider": ("value", "value"), "el.switch": ("value", "value"), "el.button": ("pressed", "pressed"),
            "el.date-range": ("value", "."), "el.filter-bar": ("value", ".")}
    for kind, (prop, detail) in want.items():
        k = kinds[kind]
        assert k["bind"].get(prop) == {"event": "change", "detail": detail}, kind
        d = k["eventDetail"]["change"]["detail"]
        assert d != {"type": "null"} and not k["eventDetail"]["change"].get("untyped"), kind
        if detail != ".":
            assert detail in d["properties"], kind


@pytest.mark.static
def test_date_values_are_iso_dates():
    """Gate GA B3: the value of el.date and the ends of el.date-range carry the yyyy-mm-dd pattern, so they fit a `date` state."""
    kinds = _kinds()
    pat = re.compile(json.loads((OS.FINISH / "_common.json").read_text(encoding="utf-8"))["defs"]["IsoDate"]["pattern"])
    assert pat.match("2026-11-06") and not pat.match("6 Nov 2026") and not pat.match("2026-13-01")
    date = kinds["el.date"]
    doc = _schema(date)
    assert doc["$defs"]["drishti-date"]["properties"]["value"]["$ref"] == "#/$defs/IsoDate"
    assert doc["$defs"]["DateChange"]["properties"]["value"]["anyOf"][0] == {"$ref": "#/$defs/IsoDate"}
    rng = kinds["el.date-range"]["eventDetail"]["change"]["detail"]
    assert rng["anyOf"][0]["properties"] == {"from": {"$ref": "#/$defs/IsoDate"}, "to": {"$ref": "#/$defs/IsoDate"}}
    assert doc["$defs"]["IsoDate"]["pattern"] == pat.pattern


@pytest.mark.static
def test_grid_editing_is_a_sutras_and_its_edit_event_is_typed():
    """`editing` and a column's `editable` and `editor` are written by a Sutra, and `drishti:edit-transaction` says what was changed; the
    hooks (writeBack, propose) and the host's own editors stay a page's script."""
    grid = _kinds()["el.grid"]
    assert grid["options"]["editing"]["class"] == "value"
    doc = _schema(grid)
    settings = doc["$defs"]["GridEditingOptions"]
    assert set(settings["properties"]) == {"batch", "fourEyes", "undoLimit", "tabEditable", "locale"}
    col = doc["$defs"]["ColumnDef"]["properties"]
    assert col["editable"]["type"] == "boolean" and "x-code" not in col["editor"]
    assert grid["options"]["editors"]["class"] == "code-only"
    detail = grid["eventDetail"]["edit-transaction"]["detail"]
    assert set(detail["properties"]) == {"id", "source", "status", "proposalId", "message", "edits"}
    assert not grid["eventDetail"]["edit-transaction"].get("untyped")
    assert set(doc["$defs"]["GridCellChange"]["properties"]) == {"rowId", "colId", "field", "old", "value"}


@pytest.mark.static
def test_a_form_fields_options_are_the_union_of_its_widgets_options():
    """b5 of the P0-B read: FieldSchema.options is typed by widget (the input elements' option typedefs and the form's own), not loose."""
    form = _kinds()["el.form"]
    doc = _schema(form)
    opts = doc["$defs"]["FieldSchema"]["properties"]["options"]
    names = [a["$ref"].split("/")[-1] for a in opts["anyOf"]]
    assert {"ComboboxOptions", "TreePickerOptions", "DatePickerOptions", "CodeEditorOptions", "ColumnMapOptions", "FormulaFieldOptions",
            "TextareaFieldOptions"} <= set(names)
    assert not OS.loose(opts, doc["$defs"]), "the widget options reach no loose place"
    for n in names:
        assert doc["$defs"][n].get("additionalProperties") is False, n
    assert "options" not in OS.load_finish("drishti-form").get("def_patch", {}).get("FieldSchema", {})


@pytest.mark.static
def test_a_named_type_property_that_is_only_a_code_mark_is_not_a_shape(tmp_path, monkeypatch):
    monkeypatch.setattr(OS, "FINISH", tmp_path)
    (tmp_path / "x.json").write_text(json.dumps({"def_patch": {"T": {"a": {"x-code": "why"}, "b": {"type": "string"}}},
                                                 "options": {"o": {"class": "code-only"}, "p": {"schema": {"type": "string"}}}}), encoding="utf-8")
    assert OS.finish_overrides("x") == 2


@pytest.mark.static
def test_no_expression_option_is_loose():
    """Gate GA B6 (first half): an option a Rachana expression may fill is a scalar with a schema, never a loose place."""
    bad = [f"{k['kind']}.{n}" for k in _kinds().values() for n, o in k["options"].items() if o["class"] == "expression" and o.get("loose")]
    assert not bad, bad


SINK = re.compile(r"\.innerHTML\s*=|\.outerHTML\s*=|insertAdjacentHTML|document\.write|DOMParser|createContextualFragment|\bsrcdoc\b|markupNodes\(")


@pytest.mark.static
def test_no_option_text_reaches_html_and_the_markdown_and_attribute_places_are_listed():
    """Gate GA B6 (second half) and b7: in the libraries of the kinds, nothing writes HTML from text (no innerHTML, outerHTML,
    insertAdjacentHTML, document.write, DOMParser, srcdoc); every basic-markup drawing (markupNodes, DOM nodes) and every option that
    names attributes of the page is on the `sinks` list of rules.json, which containment gate GC reads. A listed option is a real one."""
    kinds = _kinds()
    sinks = OS.RULES["sinks"]
    assert sinks["innerHTML"] == {}, "an option whose text reaches innerHTML is code-only, never listed as allowed"
    libs = sorted({k["library"] for k in kinds.values()})
    html, markup = [], set()
    for lib in libs:
        for f in sorted((ROOT / "elements" / lib / "src").glob("*.js")):
            for i, line in enumerate(f.read_text(encoding="utf-8").splitlines(), 1):
                s = line.strip()
                if s.startswith(("*", "//", "/*")) or not SINK.search(line):
                    continue
                if "markupNodes(" in line:
                    if not s.startswith("export function"):
                        markup.add(f.name)
                else:
                    html.append(f"{f.relative_to(ROOT)}:{i}")
    assert not html, f"text written as HTML in an element library: {html}"
    assert markup <= {"drishti_views-inert.js", "drishti_views-words.js"}, f"a new basic-markup drawing: list it under sinks.markdown: {markup}"
    by_tag = {k["tag"]: k for k in kinds.values()}
    for place in list(sinks["markdown"]) + list(sinks["attributes"]):
        tag, opt = place.rsplit(".", 1)
        assert opt in by_tag[tag]["options"], place
    for k in kinds.values():
        for n, o in k["options"].items():
            if n in ("attrs", "data") and o["class"] != "data" and o["class"] != "code-only":
                assert f"{k['tag']}.{n}" in sinks["attributes"], f"{k['tag']}.{n} names attributes: list it under sinks.attributes"


#: setAttribute with a name that is not a literal, where the names are the library's own (a fixed list or SVG drawing attributes), never an
#: option's or a page's: file name -> why. Any other such call must go through the kernel's attrAllowed on the same line.
FIXED_ATTR_NAMES = {
    "drishti_chart-scale.js": "['x', 'y'] of the scale bar",
    "drishti_cells.js": "a sparkline's own SVG attributes",
    "drishti_grid-body.js": "ROW_ATTRS and CELL_ATTRS, the grid's fixed lists",
    "drishti_grid-dom.js": "data-density and data-layout copied from the grid's root",
    "drishti_grid-editors.js": "the editor's ARIA attributes passed to a host editor's element",
    "drishti_combobox.js": "the combobox ARIA attributes of a page's own input",
    "drishti_tags-input.js": "the combobox ARIA attributes of its input",
    "drishti_select.js": "selectEl's attributes, named by the page's script that calls it",
    "drishti_tree-draw.js": "the tree's own SVG attributes",
}


#: a name that is not ONE whole literal: a variable, a quoted prefix joined to a value ('data-' + x), a template with ${}
DYNAMIC_ATTR = re.compile(r"setAttribute(?:NS)?\(\s*(?!'[^'\n]*'\s*,|\"[^\"\n]*\"\s*,|`[^`$\n]*`\s*,)[^,]+,")
#: a computed key in the attrs or data map handed to the element maker (h, el): { [expr]: value }
COMPUTED_ATTR = re.compile(r"\b(?:attrs|data)\s*:\s*\{(?:[^{}]*,)?\s*\[[^\]]+\]\s*:")


@pytest.mark.static
def test_the_attribute_guard_sees_a_quoted_prefix_a_template_and_a_computed_key():
    """S15 review 6.3: the shapes el.form's optionHook, submitHook and pathAttr had are caught; plain literals and a ternary are not."""
    caught = ["c.setAttribute('data-' + fs.optionHook, String(o.value));", "b.setAttribute(`data-${hook}`, '');", "el.setAttribute(name, v);",
              "attrs: { [form.pathAttr || 'data-path']: f.path } });", "data: { act: 'x', [key]: 1 }"]
    passed = ["x.setAttribute('role', 'group');", "x.setAttribute(\"aria-label\", t);", "attrs: { 'aria-label': text + (well ? ' in ' + NAMES[well] : ', a field') }"]
    for line in caught:
        assert DYNAMIC_ATTR.search(line) or COMPUTED_ATTR.search(line), line
    for line in passed:
        assert not (DYNAMIC_ATTR.search(line) or COMPUTED_ATTR.search(line)), line


@pytest.mark.static
def test_no_element_sets_an_attribute_named_from_outside_without_attr_allowed():
    """el.button attrs and data and a form field's hook: an attribute whose name comes from an option goes through the kernel's attrAllowed
    (on* handlers, style, src refused), the one shared check; a name that is not a literal is either checked there or in FIXED_ATTR_NAMES."""
    libs = sorted({k["library"] for k in _kinds().values()})
    dynamic, computed = DYNAMIC_ATTR, COMPUTED_ATTR
    checked = ("attrAllowed", "dataAttrOf")
    bad = []
    for lib in libs:
        for f in sorted((ROOT / "elements" / lib / "src").glob("*.js")):
            for i, line in enumerate(f.read_text(encoding="utf-8").splitlines(), 1):
                if line.strip().startswith(("*", "//", "/*")):
                    continue
                if (dynamic.search(line) or computed.search(line)) and not any(c in line for c in checked) and f.name not in FIXED_ATTR_NAMES:
                    bad.append(f"{f.relative_to(ROOT)}:{i}")
    assert not bad, f"an attribute named from outside the library without attrAllowed: {bad}"
    button = _kinds()["el.button"]["options"]
    assert button["attrs"]["class"] == "code-only", "el.button attrs: a page's script only"


@pytest.mark.static
def test_a_sutra_writes_no_data_or_named_attribute_on_a_button_or_a_form_control():
    """A console page's handlers key on data-*: el.button data and attrs, the same on each button of a group and a form field's hook
    are a page's script's (code-only), so a Sutra names no attribute of the page through them."""
    kinds = _kinds()
    for name in ("action", "data", "attrs"):
        assert kinds["el.button"]["options"][name]["class"] == "code-only", name
    inputs = json.loads((ROOT / "elements" / "drishti-inputs-core" / "drishti_options.schema.json").read_text(encoding="utf-8"))
    button = inputs["$defs"]["ButtonOptions"]
    for name in ("action", "data", "attrs"):
        assert "x-code" in button["properties"][name], f"a button of a group takes no {name} from a Sutra"
    assert button["additionalProperties"] is False
    forms = json.loads((ROOT / "elements" / "drishti-inputs-forms" / "drishti_options.schema.json").read_text(encoding="utf-8"))
    field = forms["$defs"]["FieldSchema"]
    for name in ("hook", "optionHook", "itemHook", "addHook"):
        assert "x-code" in field["properties"][name], f"a form field's {name} names attributes: a page's script's"
    assert field["additionalProperties"] is False
    for name in ("pathAttr", "submitHook"):
        assert kinds["el.form"]["options"][name]["class"] == "code-only", f"el.form {name} names an attribute: a page's script's"


ADDRESS = re.compile(r"^(src|url|href|routes|link|source|path)$|(Src|Url|URL|Href|Base|Source|Path)$")


def _stringy(v, defs, seen=frozenset()):
    """A text, or a union (anyOf/oneOf) with a text in it, a $ref followed once."""
    if not isinstance(v, dict):
        return False
    ref = v.get("$ref", "").split("/")[-1]
    if ref and ref not in seen:
        return _stringy(defs.get(ref, {}), defs, seen | {ref})
    return v.get("type") == "string" or "string" in (v.get("type") or []) or any(_stringy(x, defs, seen) for x in (v.get("anyOf") or []) + (v.get("oneOf") or []))


@pytest.mark.static
def test_no_address_like_option_is_one_a_sutra_writes():
    """A Sutra names no address an element fetches, connects to or links to: such an option or member is code (stripped), code-only or
    the host's (x-host). Unions with a text in them count, and so do the members of a data entry's spec (a chart's data.source is
    fetched): only its rows are not an address the Sutra writes."""
    bad = []
    # a member that names a field, never an address: the board card's link (the field a selection reports), a sankey's source (the
    # field of a flow's start), a graph edge's source (a node's id)
    names_a_field = {"drishti-board.card.link", "drishti-chart.spec.source", "drishti-chart.samples[].source", "drishti-graph.data.edges[].source"}
    def walk(n, where, defs, seen, rows=True):
        if not isinstance(n, dict) or n.get("x-code") or n.get("x-host") or n.get("x-class") == "code-only":
            return
        if n.get("x-class") == "data":
            rows = False                                              # the rows of a data entry are not an address; its spec's members are walked
        ref = n.get("$ref", "").split("/")[-1]
        if ref and ref not in seen:
            walk(defs.get(ref, {}), where, defs, seen | {ref}, rows)
        for name, v in (n.get("properties") or {}).items():
            writable = not (v.get("x-code") or v.get("x-host") or v.get("x-class") == "code-only")
            # an object is not an address (a chart's link is a selection bus, a view's links hold only hooks); routes is a map of them
            if writable and ADDRESS.search(name) and (_stringy(v, defs) or name == "routes"):
                bad.append(f"{where}.{name}")
            walk(v, f"{where}.{name}", defs, seen)
        if rows:
            for key in ("items", "additionalProperties"):
                walk(n.get(key), where + "[]", defs, seen)
        for v in (n.get("anyOf") or []) + (n.get("oneOf") or []):
            walk(v, where, defs, seen, rows)
    for kind in _kinds().values():
        lib = json.loads((ROOT / "elements" / kind["library"] / "drishti_options.schema.json").read_text(encoding="utf-8"))
        walk(lib["$defs"][kind["tag"]], kind["tag"], lib["$defs"], frozenset())
    bad = sorted(b for b in set(bad) - names_a_field)
    assert not bad, f"an address a Sutra may write: {bad}"


def _open_places(s, defs, path, walking=()):
    """The places under ``s`` that hold an open object (as Rachana's compiler reads them): not closed, not a typed map, not x-loose
    (deliberately any JSON), not code and not rows of a data entry."""
    if not isinstance(s, dict) or s.get("x-loose") or "x-code" in s or s.get("x-class") in ("code-only", "data"):
        return []
    ref = s.get("$ref", "")
    if ref.startswith("#/$defs/"):
        name = ref.split("/")[-1]
        return [] if name in walking else _open_places(defs[name], defs, path, walking + (name,))
    if "anyOf" in s:
        return [p for i, a in enumerate(s["anyOf"]) for p in _open_places(a, defs, f"{path}|{i}", walking)]
    if s.get("type") == "object" or "properties" in s:
        rest = s.get("additionalProperties")
        if rest is not False and not isinstance(rest, dict):
            return [path]
        out = _open_places(rest, defs, path + ".*", walking) if isinstance(rest, dict) else []
        return out + [p for k, v in s.get("properties", {}).items() for p in _open_places(v, defs, f"{path}.{k}", walking)]
    return _open_places(s.get("items"), defs, path + "[]", walking)


@pytest.mark.static
def test_no_open_nested_object_in_an_event_detail_or_in_the_options_of_an_offered_or_use_kind():
    """A release copy leaves out no kind for its event details, and no kind a Sutra places (or is told the Core way for) has a nested
    bare object in its options."""
    bad = []
    for kind in _kinds().values():
        defs = json.loads((ROOT / "elements" / kind["library"] / "drishti_options.schema.json").read_text(encoding="utf-8"))["$defs"]
        for name, event in kind["eventDetail"].items():
            bad += _open_places(event["detail"], defs, f"{kind['kind']} event {name}")
        if kind["genui"] == "offered" or kind.get("use"):
            bad += _open_places(defs[kind["tag"]], defs, f"{kind['kind']} options")
    assert not bad, "open nested objects: close them in the JSDoc source (typed fields or a named record type): " + ", ".join(bad)

