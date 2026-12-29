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

"""The migration kit (3.7.0, M17): `tools/elements/migrate.py --scan FOLDER` reports every reach into a library's source, every part entry and every
old name, and edits nothing; the old-to-new name table of docs/topics/installing.md is generated from the manifests. The consumer here is built in a scratch folder
in the shape of section 1.4 of the plan: Drishti's four reach-ins and six part entries, a sample with none."""
import hashlib
import json
import subprocess
import sys

import pytest

from conftest import ROOT

TOOL = ROOT / "tools" / "elements" / "migrate.py"
sys.path.insert(0, str(ROOT / "tools" / "elements"))
import migrate  # noqa: E402


def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def snapshot(folder):
    return {p.relative_to(folder).as_posix(): (hashlib.sha256(p.read_bytes()).hexdigest(), p.stat().st_mtime_ns) for p in sorted(folder.rglob("*")) if p.is_file()}


def run(folder, *more):
    return subprocess.run([sys.executable, str(TOOL), "--scan", str(folder), *more], capture_output=True, text=True)


@pytest.fixture(scope="module")
def drishti_like(tmp_path_factory):
    t = tmp_path_factory.mktemp("consumer")
    V = "../../../vendor/drishti-elements/3.6.0/elements/"
    write(t / "web/static/render/3.6.0/m/drishti_screen.js",
          f"import {{ paint as paintView }} from '{V}drishti-views/src/drishti_index.js';\n"
          f"import * as GeoPart from '{V}drishti-chart/src/drishti_geohelper.js';\n"
          f"const VIEWS_SRC = '{V}drishti-views/src/';\nconst part = (file) => import(VIEWS_SRC + file);\n"
          "const LIBRARIES = {\n  get 'drishti-views:icons'() { return part('drishti_icons.js'); }, get 'drishti-views:pages'() { return part('drishti_pages.js'); },\n"
          "  get 'drishti-views:overlays'() { return part('drishti_overlays.js'); }, get 'drishti-views:makers'() { return part('drishti_makers.js'); },\n"
          "  get 'drishti-views:tabletools'() { return part('drishti_tabletools.js'); }\n};\n")
    write(t / "tests/test_a.py", "p = static_path('elements/drishti-core/src/drishti_base.js')\n")
    write(t / "tests/test_b.py", "p = static_path('elements/drishti-tree/src/drishti_tree-outline.js')\n")
    write(t / "tests/test_c.py", "# static/elements/drishti-core/src/drishti_resize.js\n")
    write(t / "tests/test_d.py", "p = static_path('elements/drishti-grid/src/drishti_doc-console.js')\n")
    write(t / "web/static/elements/drishti-risk/src/drishti_risk-kinds2.js", " * @returns {import('../../drishti-chart/src/drishti_chart-spec.js').BuiltChart}\n")
    write(t / "web/static/elements/drishti-insight/src/mine.js", "const x = 'elements/drishti-insight/src/drishti_insight-explain.js';\n")
    write(t / "node_modules/x/y.js", "import 'drishti-core/src/drishti_base.js';\n")
    write(t / "web/static/vendor/drishti-elements/3.6.0/drishti-elements.json", "{}")
    write(t / "web/static/vendor/drishti-elements/3.6.0/elements/drishti-core/src/drishti_base.js", "import 'drishti-grid/src/drishti_columns.js';\n")
    write(t / "page.html", "<script src=\"/v/elements/drishti-grid/drishti_grid.js\"></script>\n<script>Drishti.elements.load('drishti-grid'); Drishti.elements.loadPart('drishti-views', 'makers'); const g = Drishti.elements.inputs;</script>\n")
    return t


@pytest.mark.static
def test_the_scan_finds_what_section_1_4_lists_and_nothing_else(drishti_like):
    res = migrate.scan(drishti_like)
    reach = sorted(f["found"] for f in res["findings"] if f["kind"] == "reach-in")
    assert reach == ["drishti-core/src/drishti_base.js", "drishti-core/src/drishti_resize.js", "drishti-grid/src/drishti_doc-console.js", "drishti-tree/src/drishti_tree-outline.js"]
    parts = [(f["file"], f["line"]) for f in res["findings"] if f["kind"] == "part-entry"]
    assert len(parts) == 6 and {f for f, _ in parts} == {"web/static/render/3.6.0/m/drishti_screen.js"}
    assert res["counts"]["type-ref"] == 1                                   # the JSDoc import() type in the host's library: reported, not counted by --strict
    assert not [f for f in res["findings"] if "insight" in f["found"]]       # a host's own library is the host's
    assert not [f for f in res["findings"] if f["file"].startswith(("node_modules", "web/static/vendor"))]
    homes = {f["found"]: f["advice"] for f in res["findings"] if f["kind"] == "reach-in"}
    assert "drishti-kernel" in homes["drishti-core/src/drishti_base.js"] and "drishti-resize" in homes["drishti-core/src/drishti_resize.js"]
    assert "drishti-tree-core" in homes["drishti-tree/src/drishti_tree-outline.js"] and "drishti-tables" in homes["drishti-grid/src/drishti_doc-console.js"]


@pytest.mark.static
def test_old_names_are_found_in_each_of_their_spellings(drishti_like):
    found = [f["found"] for f in migrate.scan(drishti_like)["findings"] if f["kind"] == "old-name" and f["file"] == "page.html"]
    assert "drishti-grid/drishti_grid.js" in found and "'drishti-grid'" in found and "loadPart('drishti-views', 'makers')" in found and "Drishti.elements.inputs" in found


@pytest.mark.static
def test_the_scan_edits_nothing_and_strict_says_so_in_its_exit_code(drishti_like):
    before = snapshot(drishti_like)
    out = run(drishti_like)
    assert out.returncode == 0 and "reach-in: 4" in out.stdout and "part-entry: 6" in out.stdout and "nothing written" in out.stdout
    assert run(drishti_like, "--strict").returncode == 1
    assert json.loads(run(drishti_like, "--json").stdout)["counts"]["reach-in"] == 4
    assert snapshot(drishti_like) == before


@pytest.mark.static
def test_a_clean_consumer_passes_strict(tmp_path):
    write(tmp_path / "page.html", "<script src=\"/v/elements/drishti-kernel/drishti_kernel.js\"></script><script>Drishti.elements.load('drishti-grid-view');</script>\n")
    assert run(tmp_path, "--strict").returncode == 0
    assert run(tmp_path / "nowhere").returncode == 2


def test_an_earlier_spelling_of_a_grid_option_is_an_old_option_finding_and_strict_counts_it(tmp_path):
    write(tmp_path / "app.js", "const g = createGrid(el, { columns: [{ field: 'x', aggFunc: 'max', enableRowGroup: true }], sideBar: true });\n"
                               "g.applyTransaction({ add: [] });\nrequest.valueCols.map((v) => v.aggFunc);\nconst f = aggFunc('sum');\n")
    write(tmp_path / "graph.js", "graph.applyTransaction({ add: [] });\n")   # a graph's own method: not the grid's
    res = migrate.scan(tmp_path)
    got = sorted((f["file"], f["line"], f["found"]) for f in res["findings"] if f["kind"] == "old-option")
    assert got == [("app.js", 1, "aggFunc"), ("app.js", 1, "enableRowGroup"), ("app.js", 1, "sideBar"), ("app.js", 2, "applyTransaction")], got
    assert run(tmp_path, "--strict").returncode == 1
    assert "| `sideBar` | `sidePanel` |" in subprocess.run([sys.executable, str(TOOL), "--table"], capture_output=True, text=True).stdout



def test_a_row_models_applytransaction_is_not_an_old_option(tmp_path):
    """The row-model contract keeps applyTransaction (only GridModel's methods were renamed): a call on the grid's row model, on a name the
    file set from .rowModel, and a row model's own method are not findings; the grid's own call beside them still is."""
    write(tmp_path / "rows.js", "const g = createGrid(el, { columns: [] });\nvar rm = g.model.rowModel, n = 0;\nn += rm.applyTransaction({ remove: [] }).remove.length;\n"
                                "g.model.rowModel.applyTransaction({ add: [] });\n"
                                "  applyTransaction(t) {\ng.applyTransaction({ add: [] });\n")
    got = [(f["line"], f["found"]) for f in migrate.scan(tmp_path)["findings"] if f["kind"] == "old-option"]
    assert got == [(6, "applyTransaction")], got

@pytest.mark.static
def test_the_name_table_is_the_manifests_and_the_guide_carries_it():
    tree = migrate.Tree(ROOT / "elements")
    table = migrate.table_markdown(tree)
    for old, spec in tree.libs.items():
        for member in spec.get("legacy") or []:
            assert f"`{member}`" in table
        for part, p in (spec.get("parts") or {}).items():
            for alias in p.get("alias") or []:
                assert f"| `{old}:{part}` | `{alias}`" in table
    for planned in ("drishti-graph", "drishti-data", "drishti-events", "drishti-views"):
        assert f"| `{planned}` |" in table
    guide = (ROOT / "docs" / "topics" / "installing.md").read_text(encoding="utf-8")
    assert table in guide, "docs/topics/installing.md is stale: run python3 tools/docs/elements_api.py"


@pytest.mark.static
def test_the_old_names_are_the_nine_libraries_and_sixteen_parts_of_the_baseline():
    recorded = json.loads((ROOT / "tests" / "baseline_v3_6_0" / "api_surface.json").read_text(encoding="utf-8"))
    parts = {f"{lib}:{part}" for lib, ps in migrate.OLD_PART_ENTRIES.items() for part in ps}
    assert set(recorded) - {"drishti-designer"} == set(migrate.OLD_MEMBERS) | parts and len(parts) == 16
