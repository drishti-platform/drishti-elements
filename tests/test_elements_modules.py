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
"""The module guards of the modularization (3.7.0, plan section 3.2 and 3.3), a quick file check the gate runs.

The checks are in tools/elements/guard.py; here each runs on the real tree against its baseline, and on a small planted tree to show it
catches a violation. A BASELINE is today's findings: it only shrinks (a finding that is gone must be removed from it, a new one fails), and the
packages that fix them (M04 the duplicates, M12 the imports, M13 the run-time names and globals) empty it. Findings are keyed by file and name,
never by library folder, so a move between libraries does not touch a baseline.

* 1 requires is a DAG and respects the layers (no baseline)
* 2 a library imports another only through its entry, and only one it requires (no baseline: the build refuses it too)
* 3 no file under elements/, gallery/ or tests/ names another module's internal path (PATHS, empty at the gate)
* 4 every library a library names at run time is declared; its registry points are listed (NAMES, empty after M13)
* 5 no API is taken from a global (GLOBALS, empty after M13)
* 6 the kernel imports nothing; a core, model or spec library names none of its own family (no baseline)
* 7 nothing fine requires a legacy name (LEGACY, a ratchet during the migration, empty after M12)
* the duplicate guard: identical bodies in two libraries (DUP_CROSS, empty after M04), twice inside one library (DUP_INSIDE, only shrinks)"""
import json
import sys
from pathlib import Path

import pytest

pytestmark = pytest.mark.static

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools" / "elements"))
import guard  # noqa: E402

# ---- the baselines (today's findings; they only shrink) ----------------------------------------------------------------------------
PATHS = {
    'elements/drishti-events-core/src/drishti_trace.js|drishti_explain.js': 1,
    'elements/drishti-graph-core/src/drishti_graph-export.js|drishti_files.js': 2,
    'elements/drishti-graph-core/src/drishti_graph-scene.js|drishti_visual.js': 1,
    'elements/drishti-grid-model/src/drishti_export.js|drishti_files.js': 1,
    'elements/drishti-grid-view/src/drishti_grid-fields.js|drishti_field-picker.js': 1,
    'elements/drishti-tree-core/src/drishti_tree-draw.js|drishti_visual.js': 1,
    'elements/drishti-tree-core/src/drishti_tree-model.js|drishti_files.js': 1,
    'tests/elements/geohelper.test.mjs|drishti_chart-panel-draw.js': 1,
    'tests/elements/pivot-fields.test.mjs|drishti_grid-fields.js': 1,
    'tests/elements/restricted.test.mjs|drishti_columns.js': 1,
    'tests/elements/sequence.test.mjs|drishti_sequence-model.js': 1,
    'tests/elements/views-board.test.mjs|drishti_board-model.js': 1,
    'tests/elements/views-dense.test.mjs|drishti_views-drawn.js': 1,
    'tests/elements/views-dense.test.mjs|drishti_views-present.js': 1,
    'tests/elements/views-inert.test.mjs|drishti_live-edit.js': 1,
    'tests/elements/views-inert.test.mjs|drishti_views-cells.js': 1,
    'tests/elements/views-threads.test.mjs|drishti_threads-model.js': 1,
}
NAMES = {
    'elements/drishti-events-inspector/src/drishti_inspector.js|drishti-grid': 2,
    'elements/drishti-views-tabletools/src/drishti_tabletools-tree.js|drishti-tree': 2,
    'elements/drishti-views-core/src/drishti_views-controls.js|drishti-inputs': 2,
    'elements/drishti-views-core/src/drishti_views-data.js|drishti-data': 6,
    'elements/drishti-views-core/src/drishti_views-forms.js|drishti-inputs': 2,
    'elements/drishti-views-core/src/drishti_views-live.js|drishti-events': 1,
    'elements/drishti-events-core/src/drishti_events-hub.js|drishti-events': 2,      # M09: the hub opens the inspector part by its old name (M13 asks the registry)
    'elements/drishti-views-core/src/drishti_views-paint.js|drishti-chart': 6,
    'elements/drishti-views-core/src/drishti_views-paint.js|drishti-graph': 1,
    # M10: the views libraries still ask for their parts by the old name (loadPart('drishti-views', 'makers'): the pack's alias files answer); M13 asks the registry
    'elements/drishti-views-core/src/drishti_views-cells.js|drishti-views': 1,
    'elements/drishti-views-core/src/drishti_views-controls.js|drishti-views': 1,
    'elements/drishti-views-core/src/drishti_views-paint.js|drishti-views': 4,
    'elements/drishti-views-core/src/drishti_views-panels.js|drishti-views': 2,
    'elements/drishti-views-core/src/drishti_views-screen.js|drishti-views': 2,
    'elements/drishti-views-kinds/src/drishti_views-charts.js|drishti-views': 1,
    'elements/drishti-views-kinds/src/drishti_views-tables.js|drishti-views': 4,
    'elements/drishti-views-pages/src/drishti_pages-icons.js|drishti-views': 2,
    'elements/drishti-views-shell/src/drishti_shell-parts.js|drishti-views': 1,
    'elements/drishti-views-shell/src/drishti_shell-view.js|drishti-views': 1,
}
GLOBALS = {
    'elements/drishti-events-core/src/drishti_events-hub.js|loaded(drishti-events)': 1,      # M09: likewise
    'elements/drishti-maps/src/drishti_geohelper.js|Drishti.elements.core': 1,
    'elements/drishti-events-inspector/src/drishti_inspector.js|loaded(drishti-grid)': 1,
    'elements/drishti-grid-view/src/drishti_grid-editors.js|loaded(drishti-inputs)': 9,
    'elements/drishti-views-core/src/drishti_views-paint.js|libs table': 8,
    'elements/drishti-views-core/src/drishti_views-paint.js|loaded(drishti-chart)': 2,
}
DUP_CROSS: dict = {}      # M04 gave each of the findings of M02b one home (the kernel's drishti_shared.js, drishti-values' MONTHS): it is empty and stays so
DUP_INSIDE = {
    'fd31519a46': 'function(env, spec) { const s = env.selected',
    '309e609848': "= { filters: 'Filters', rows: 'Rows', column",
}
LEGACY: dict = {
                'drishti-chart-core|drishti-inputs': 1, 'drishti-chart-maps|drishti-inputs': 1, 'drishti-graph-core|drishti-inputs': 1, 
                'drishti-tables|drishti-inputs': 1, 'drishti-grid-view|drishti-inputs': 1, 'drishti-grid-live|drishti-inputs': 1,      # M05: the inputs' old name is a pack; the libraries that required it still do (M06 to M11 narrow their own, M12 the grid family's)
                # "<fine library>|<old name it requires>": graph still requires the grid's old name (M09 narrows it)
                **{f'drishti-{n}|drishti-core': 1 for n in ('chart-core', 'chart-kinds', 'chart-maps', 'maps', 'chart-panels', 'chart-report', 'chart-vega', 'data-core', 'data-rdp', 'events-core', 'events-link', 'events-mock', 'events-inspector', 'graph-core', 'graph-table', 'grid-ag', 'grid-live', 'grid-model', 'grid-view', 'tables')}}   # M04: drishti-core is an old name now, every library still requires it; M12 empties it
LEGACY.update({f'drishti-tree-{n}|drishti-core': 1 for n in ('core', 'grid', 'spans', 'decomposition', 'sequence')})      # M08: likewise the fine tree libraries
LEGACY.update({f'drishti-views-{n}|drishti-core': 1 for n in ('core', 'kinds', 'shell', 'pages', 'overlays', 'makers', 'tabletools', 'threads', 'board', 'dense')})      # M10: likewise the fine views libraries
LEGACY.update({f'drishti-inputs-{n}|drishti-core': 1 for n in ('core', 'dates', 'code', 'forms', 'filters', 'approval')})      # M05: the fine inputs libraries require the core's old name too


def _assert_ratchet(what, found, baseline):
    new, stale = guard.ratchet(found, baseline)
    assert not new, f"{what}: new findings (fix them; a baseline never grows):\n" + "\n".join(new)
    assert not stale, f"{what}: fixed, remove them from the baseline in this test file:\n" + "\n".join(stale)


# ---- the real tree ---------------------------------------------------------------------------------------------------------------------
def test_1_requires_is_a_dag_and_respects_the_layers():
    assert guard.dag(ROOT) == []


def test_2_a_library_imports_another_only_through_its_entry_and_only_one_it_requires():
    assert guard.imports(ROOT) == []


def test_3_no_file_names_another_modules_internal_path():
    _assert_ratchet("internal paths", guard.internal_paths(ROOT), PATHS)


def test_4_every_library_named_at_run_time_is_declared():
    _assert_ratchet("run-time library names", guard.declared_names(ROOT), NAMES)


def test_4_every_registry_point_is_listed_in_the_manifest():
    assert guard.registry_points(ROOT) == []


def test_5_no_library_takes_another_apis_from_a_global():
    _assert_ratchet("API from a global", guard.globals_api(ROOT), GLOBALS)


def test_6_the_kernel_imports_nothing_and_a_core_names_none_of_its_features():
    assert guard.kernel_and_cores(ROOT) == []


def test_7_no_fine_library_requires_a_legacy_name():
    _assert_ratchet("a legacy name required", guard.legacy_requires(ROOT), LEGACY)


def test_the_duplicate_guard_across_libraries():
    found = {h: 1 for h, v in guard.duplicates(ROOT).items() if v["scope"] == "cross"}
    _assert_ratchet("a body held in two libraries: give it one home in the kernel or the values library", found, {h: 1 for h in DUP_CROSS})


def test_the_duplicate_guard_inside_a_library():
    found = {h: 1 for h, v in guard.duplicates(ROOT).items() if v["scope"] == "inside"}
    _assert_ratchet("a body held twice inside one library", found, {h: 1 for h in DUP_INSIDE})


def test_the_manifests_read_by_the_guards_are_the_ones_the_loader_follows():
    # the guard reads `uses`, `needs`, `provides`, `legacy` and a part's `alias`; the generated index carries them for the loader
    index = json.loads((ROOT / "elements" / "drishti_elements.json").read_text(encoding="utf-8"))
    for name, spec in guard.libraries(ROOT).items():
        for key in ("uses", "needs", "provides", "legacy"):
            assert spec.get(key) == index["libraries"][name].get(key), (name, key)


# ---- each guard catches a planted violation ---------------------------------------------------------------------------------------
LICENCE = "/* Drishti Elements. Copyright (c) 2026 Ashutosh Sinha. */\n"


def tree(tmp_path, libs: dict, files: dict | None = None) -> Path:
    """A small repository: ``libs`` {name: manifest fields}, ``files`` {relative path: text}. Every library has an entry src/drishti_index.js."""
    elements = tmp_path / "elements"
    elements.mkdir()
    (elements / "drishti_train.json").write_text(json.dumps({"elements": "0.0.0", "about": "x"}), encoding="utf-8")
    for name, spec in libs.items():
        d = elements / name
        (d / "src").mkdir(parents=True)
        (d / "drishti_library.json").write_text(json.dumps({"name": name, "entry": "src/drishti_index.js", "requires": [], **spec}), encoding="utf-8")
        if not (d / "src" / "drishti_index.js").exists():
            (d / "src" / "drishti_index.js").write_text(LICENCE, encoding="utf-8")
    for rel, text in (files or {}).items():
        f = tmp_path / rel
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(text, encoding="utf-8")
    return tmp_path


def test_a_clean_planted_tree_has_no_finding(tmp_path):
    root = tree(tmp_path, {"drishti-a": {}, "drishti-b": {"requires": ["drishti-a"], "uses": ["drishti-a"]}},
                {"elements/drishti-b/src/drishti_x.js": "import { f } from '../../drishti-a/src/drishti_index.js';\nload('drishti-a');\n"})
    assert guard.dag(root) == [] and guard.imports(root) == [] and guard.registry_points(root) == [] and guard.kernel_and_cores(root) == []
    assert not guard.internal_paths(root) and not guard.declared_names(root) and not guard.globals_api(root) and not guard.legacy_requires(root)
    assert not guard.duplicates(root)


def test_1_catches_a_cycle_an_unknown_library_and_a_layer_that_does_not_fall(tmp_path):
    root = tree(tmp_path, {"drishti-a": {"layer": 1, "requires": ["drishti-b"]}, "drishti-b": {"layer": 1, "requires": ["drishti-a", "drishti-gone"]}})
    found = "\n".join(guard.dag(root))
    assert "cycle" in found and "drishti-gone" in found and "lower layer" in found


def test_2_catches_a_deep_import_and_an_import_of_a_library_not_required(tmp_path):
    root = tree(tmp_path, {"drishti-a": {}, "drishti-b": {}, "drishti-c": {"requires": ["drishti-a"]}},
                {"elements/drishti-c/src/drishti_deep.js": "import { f } from '../../drishti-a/src/drishti_inner.js';\n",
                 "elements/drishti-c/src/drishti_far.js": "export * from '../../drishti-b/src/drishti_index.js';\n"})
    found = "\n".join(guard.imports(root))
    assert "drishti_inner.js" in found and "does not require" in found and found.count("drishti_far.js") == 1


def test_3_catches_an_internal_path_in_elements_gallery_and_tests_but_not_an_entry_a_part_entry_or_a_generated_file(tmp_path):
    root = tree(tmp_path, {"drishti-a": {"parts": {"p": {"file": "drishti_a-p.js", "entry": "src/drishti_p.js"}}}},
                {"tests/x.test.mjs": "import a from '../elements/drishti-a/src/drishti_inner.js';\nimport e from '../elements/drishti-a/src/drishti_index.js';\n"
                                     "import p from '../elements/drishti-a/src/drishti_p.js';\n",
                 "gallery/g.js": "const s = '/elements/drishti-a/src/drishti_other.js';\n",
                 "elements/drishti-a/a-harness.html": "<script type=module>import '../drishti-a/src/drishti_h.js'</script>\n",
                 "gallery/drishti_catalogue.js": "/* Generated by tools/docs: do not edit */\nconst c = 'drishti-a/src/drishti_gen.js';\n"})
    assert set(guard.internal_paths(root)) == {"tests/x.test.mjs|drishti_inner.js", "gallery/g.js|drishti_other.js", "elements/drishti-a/a-harness.html|drishti_h.js"}


def test_4_catches_an_undeclared_library_name_and_accepts_requires_uses_and_its_own(tmp_path):
    root = tree(tmp_path, {"drishti-a": {}, "drishti-b": {"requires": ["drishti-a"]}, "drishti-c": {"uses": ["drishti-b"]}},
                {"elements/drishti-b/src/drishti_x.js": "load('drishti-a'); ctx.library('drishti-b:part'); /* load('drishti-c') */\n",
                 "elements/drishti-c/src/drishti_y.js": "loaded('drishti-b'); ctx.styles('drishti-a:pages');\n"})
    assert dict(guard.declared_names(root)) == {"elements/drishti-c/src/drishti_y.js|drishti-a": 1}


def test_4_catches_a_registry_point_the_manifest_does_not_list(tmp_path):
    imp = "import { need, provide } from '../../drishti-k/src/drishti_index.js';\n"
    root = tree(tmp_path, {"drishti-k": {}, "drishti-a": {"requires": ["drishti-k"], "needs": ["views.kind"], "provides": {"tree.layout": ["grid"], "icons.set": ["x"]}}},
                {"elements/drishti-a/src/drishti_x.js": imp + "need('views.kind', 'gauge'); need('chart.kind', 'bar');\n"
                                                         "provide('tree.layout', 'grid', f); provide('tree.layout', 'ring', f); provide('graph.panel', 'g', f);\n"})
    found = "\n".join(guard.registry_points(root))
    assert "need('chart.kind')" in found and "'ring'" in found and "'graph.panel'" in found and "provides 'icons.set'" in found
    assert "views.kind" not in found and "'grid'" not in found
    # a helper of the same name that is not the registry's is left alone
    (tmp_path / "o").mkdir()
    other = tree(tmp_path / "o", {"drishti-a": {}}, {"elements/drishti-a/src/drishti_x.js": "const need = (op) => op;\nneed('sample');\n"})
    assert guard.registry_points(other) == []


def test_5_catches_an_api_from_a_global(tmp_path):
    root = tree(tmp_path, {"drishti-a": {}, "drishti-b": {}},
                {"elements/drishti-b/src/drishti_x.js": "const g = Drishti.elements.chart;\nconst h = libs['drishti-a'];\nnew (loaded('drishti-a').Select)(el);\n"
                                                         "const base = Drishti.elements.base; const own = loaded('drishti-b:part');\n/* Drishti.elements.grid */\n"})
    assert dict(guard.globals_api(root)) == {"elements/drishti-b/src/drishti_x.js|Drishti.elements.chart": 1, "elements/drishti-b/src/drishti_x.js|libs table": 1,
                                             "elements/drishti-b/src/drishti_x.js|loaded(drishti-a)": 1}


def test_5_leaves_the_loader_and_the_registry_to_the_kernel(tmp_path):
    root = tree(tmp_path, {"drishti-kernel": {}}, {"elements/drishti-kernel/src/drishti_loader.js": "E.libs = E.libs || {}; const x = Drishti.elements.registry;\n",
                                                  "elements/drishti-kernel/src/drishti_other.js": "const x = Drishti.elements.registry;\n"})
    assert list(guard.globals_api(root)) == ["elements/drishti-kernel/src/drishti_other.js|Drishti.elements.registry"]


def test_6_catches_a_kernel_that_imports_and_a_core_that_names_its_feature(tmp_path):
    root = tree(tmp_path, {"drishti-kernel": {"requires": ["drishti-tree"]}, "drishti-tree": {}, "drishti-tree-core": {"requires": ["drishti-kernel", "drishti-tree-grid"]},
                           "drishti-tree-grid": {"requires": ["drishti-tree-core"]}},
                {"elements/drishti-kernel/src/drishti_x.js": "import { t } from '../../drishti-tree/src/drishti_index.js';\n",
                 "elements/drishti-tree-core/src/drishti_y.js": "const layout = await load('drishti-tree-grid');\n"})
    found = "\n".join(guard.kernel_and_cores(root))
    assert "kernel and requires" in found and "the kernel imports nothing" in found
    assert "drishti-tree-core requires drishti-tree-grid" in found and "drishti_y.js names drishti-tree-grid" in found


def test_7_catches_a_fine_library_that_requires_a_legacy_name(tmp_path):
    root = tree(tmp_path, {"drishti-grid": {"legacy": ["drishti-grid-view"]}, "drishti-grid-view": {}, "drishti-tree": {"requires": ["drishti-grid"]},
                           "drishti-graph": {"requires": ["drishti-grid-view"]}})
    assert dict(guard.legacy_requires(root)) == {"drishti-tree|drishti-grid": 1}


def test_the_duplicate_guard_catches_a_body_in_two_libraries_and_a_constant_but_not_a_short_one_or_a_renamed_comment(tmp_path):
    body = "function pick(rows, key) {\n  return rows.map((r) => r[key]).filter((v) => v !== null && v !== undefined);\n}\n"
    root = tree(tmp_path, {"drishti-a": {}, "drishti-b": {}},
                {"elements/drishti-a/src/drishti_x.js": body + "const NS = 'http://www.w3.org/2000/svg';\nconst tiny = (v) => v;\nfunction dup(a) { return a; }\n",
                 "elements/drishti-b/src/drishti_y.js": "/* another name, a comment, spacing */\n" + body.replace("pick", "choose").replace("  return", "    return")
                                                         + "export const SVG = 'http://www.w3.org/2000/svg';\nconst tiny = (v) => v;\nfunction dup(a) { return a; }\n"})
    found = guard.duplicates(root)
    assert sorted(v["scope"] for v in found.values()) == ["cross", "cross"] and {v["size"] for v in found.values()} >= {31}
    (tmp_path / "t").mkdir()
    twice = tree(tmp_path / "t", {"drishti-a": {}}, {"elements/drishti-a/src/drishti_x.js": body + "const NS = 'http://www.w3.org/2000/svg';\n",
                                                      "elements/drishti-a/src/drishti_y.js": body})
    assert [v["scope"] for v in guard.duplicates(twice).values()] == ["inside"]


def test_the_ratchet_refuses_a_new_finding_and_a_stale_baseline_entry():
    new, stale = guard.ratchet({"a": 1, "b": 2}, {"a": 1, "b": 1, "gone": 1})
    assert new == ["b (x1)"] and stale == ["gone"]
    assert guard.ratchet({"a": 1}, {"a": 1}) == ([], [])
