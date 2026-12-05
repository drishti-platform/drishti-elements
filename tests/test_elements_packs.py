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

"""The bundler's packs (3.7.0, M02a): an old library name is one generated file that holds the fine libraries that replaced it, then a stub that
registers the old name as the union of their APIs; a lazy part that became a library is an alias file; `export *` across libraries leaves out
`library`, `version` and `install`; a bundle whose name is registered already keeps the first registration. Built in a scratch tree of three fine
libraries (no real library has moved yet), run under Node."""
import json
import shutil
import subprocess
import sys

import pytest

from conftest import ROOT

NODE = shutil.which("node")
BUILD = ROOT / "tools" / "elements" / "build.py"
HEADER = (ROOT / "config" / "license-header.txt").read_text(encoding="utf-8")


def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def library(tree, name, entry_src, **spec):
    base = {"name": name, "summary": name, "entry": "src/drishti_index.js", "requires": [], "css": []}
    base.update(spec)
    write(tree / "elements" / name / "drishti_library.json", json.dumps(base))
    if entry_src is not None:
        write(tree / "elements" / name / "src" / "drishti_index.js", entry_src)


@pytest.fixture(scope="module")
def tree(tmp_path_factory):
    t = tmp_path_factory.mktemp("packs")
    write(t / "config" / "license-header.txt", HEADER)
    write(t / "elements" / "drishti_train.json", json.dumps({"elements": "9.9.9", "about": "scratch"}))
    library(t, "drishti-fa", "export function alpha() { return 'a'; }\nexport const SHARED = 'fa';\nexport function install(root) { root.__installed = (root.__installed || []).concat('fa'); }\n")
    library(t, "drishti-fb", "import { alpha } from '../../drishti-fa/src/drishti_index.js';\nexport function beta() { return alpha() + 'b'; }\n"
            "export function install(root) { root.__installed = (root.__installed || []).concat('fb'); }\n", requires=["drishti-fa"])
    library(t, "drishti-fc", "export function gamma() { return 'c'; }\n")
    library(t, "drishti-old", None, requires=["drishti-fa", "drishti-fb"], legacy=["drishti-fa", "drishti-fb"],
            parts={"lazy": {"file": "drishti_old-lazy.js", "alias": ["drishti-fc"], "css": []}})
    r = subprocess.run([sys.executable, str(BUILD), "--root", str(t), "--elements", str(t / "elements")], capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
    return t


def run_node(tree, code):
    r = subprocess.run([NODE, "-e", code], capture_output=True, text=True, timeout=60, cwd=str(tree))
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


@pytest.mark.static
def test_the_pack_is_generated_and_checked(tree):
    out = subprocess.run([sys.executable, str(BUILD), "--root", str(tree), "--elements", str(tree / "elements"), "--check"], capture_output=True, text=True)
    assert out.returncode == 0, out.stdout + out.stderr
    entry = (tree / "elements/drishti-old/src/drishti_index.js").read_text(encoding="utf-8")
    assert "export * from '../../drishti-fa/src/drishti_index.js';" in entry and "export * from '../../drishti-fb/src/drishti_index.js';" in entry
    (tree / "elements/drishti-old/drishti_old.js").write_text("// edited", encoding="utf-8")
    stale = subprocess.run([sys.executable, str(BUILD), "--root", str(tree), "--elements", str(tree / "elements"), "--check"], capture_output=True, text=True)
    assert stale.returncode == 1 and "drishti_old.js" in stale.stdout
    assert subprocess.run([sys.executable, str(BUILD), "--root", str(tree), "--elements", str(tree / "elements")], capture_output=True).returncode == 0


@pytest.mark.skipif(NODE is None, reason="needs Node.js")
def test_the_pack_registers_each_fine_library_then_the_old_name_as_their_union(tree):
    got = run_node(tree, "const o = require('./elements/drishti-old/drishti_old.js'); const L = globalThis.Drishti.elements.libs;"
                         "process.stdout.write(JSON.stringify({libs: Object.keys(L), names: Object.keys(o).sort(), library: o.library, same: o.alpha === L['drishti-fa'].alpha,"
                         " installed: globalThis.__installed || null, beta: o.beta(), glob: Object.keys(globalThis.Drishti.elements).sort()}))")
    assert got["libs"] == ["drishti-fa", "drishti-fb", "drishti-old"]
    assert got["names"] == ["SHARED", "alpha", "beta", "install", "library", "version"] and got["library"] == "drishti-old", "the old name carries the fine names, an install of its own (each old bundle had one), and its own library and version"
    assert got["same"] and got["beta"] == "ab"
    assert set(got["glob"]) >= {"fa", "fb", "old", "libs"}


@pytest.mark.skipif(NODE is None, reason="needs Node.js")
def test_a_bundle_whose_name_is_registered_keeps_the_first_registration(tree):
    got = run_node(tree, "const a = require('./elements/drishti-fa/drishti_fa.js'); const L = globalThis.Drishti.elements.libs;"
                         "L['drishti-fa'] = a; delete require.cache[require.resolve('./elements/drishti-fa/drishti_fa.js')];"
                         "const b = require('./elements/drishti-fa/drishti_fa.js'); const p = require('./elements/drishti-old/drishti_old.js');"
                         "process.stdout.write(JSON.stringify({again: a === b, packSees: L['drishti-fa'] === a}))")
    assert got == {"again": True, "packSees": True}


@pytest.mark.skipif(NODE is None, reason="needs Node.js")
def test_a_part_that_became_a_library_is_an_alias_file(tree):
    got = run_node(tree, "require('./elements/drishti-old/drishti_old.js'); const p = require('./elements/drishti-old/drishti_old-lazy.js');"
                         "const E = globalThis.Drishti.elements; process.stdout.write(JSON.stringify({names: Object.keys(p).sort(), key: p.library,"
                         " same: E.libs['drishti-old:lazy'] === E.old_lazy, fc: !!E.libs['drishti-fc'], gamma: p.gamma()}))")
    assert got == {"names": ["gamma", "library", "version"], "key": "drishti-old:lazy", "same": True, "fc": True, "gamma": "c"}


@pytest.mark.static
def test_the_runtime_table_names_the_pack_and_its_parts(tree):
    m = (tree / "elements/drishti-kernel/src/drishti_manifest.js")
    assert not m.exists()                              # a scratch tree has no core: the table is the real tree's, tested below
    real = (ROOT / "elements/drishti-kernel/src/drishti_manifest.js").read_text(encoding="utf-8")
    import re
    held = re.findall(r'"(drishti-[a-z-]+)": \{[^\n]*"legacy": \[([^\]]*)\]', real)
    assert [n for n, _ in held] == ["drishti-core", "drishti-inputs", "drishti-grid", "drishti-tree", "drishti-data", "drishti-chart", "drishti-graph", "drishti-events", "drishti-views"], "M03, M04, M05, M06, M07, M08, M09, M10: the core, the inputs, the grid, the tree, the data, the chart, the graph, the events and the views are the old names that are packs so far (the others say none of the new fields)"
    members = {n: [x.strip().strip('"') for x in m.split(",")] for n, m in held}
    assert members["drishti-core"] == ["drishti-kernel", "drishti-values", "drishti-visual", "drishti-keys", "drishti-resize", "drishti-app"]
    assert members["drishti-tree"] == ["drishti-tree-core", "drishti-tree-grid", "drishti-tree-spans", "drishti-tree-decomposition"]
    assert members["drishti-grid"] == ["drishti-tables", "drishti-grid-model", "drishti-grid-window", "drishti-grid-view", "drishti-grid-ag", "drishti-grid-live"]
    assert members["drishti-inputs"] == ["drishti-inputs-core", "drishti-inputs-dates", "drishti-inputs-code", "drishti-inputs-forms", "drishti-inputs-filters"]
    assert members["drishti-chart"] == ["drishti-chart-core", "drishti-chart-kinds", "drishti-chart-panels", "drishti-chart-vega", "drishti-maps", "drishti-chart-maps"]
    assert members["drishti-views"] == ["drishti-views-spec", "drishti-views-core", "drishti-views-kinds"]
    assert '"alias": ["drishti-inputs-approval"]' in real, "the approval part of drishti-inputs became a library: the table keeps the old part as its alias"
    assert members["drishti-data"] == ["drishti-data-core", "drishti-data-rdp"]
    assert members["drishti-graph"] == ["drishti-graph-core", "drishti-graph-table"]
    assert members["drishti-events"] == ["drishti-events-core", "drishti-events-link"]
    assert real.count('"provides"') == 5 and '"provides": {"tree.layout": ["grid"]}' in real and '"provides": {"graph.panel": ["tables"]}' in real, "M08, M09, grid parity E02, E04: the tree grid, the graph tables and the two row-model libraries are the libraries that add to a registry point so far"
    assert '"provides": {"grid.rowModel": ["client", "server"]}' in real and '"provides": {"grid.rowModel": ["columnar"]}' in real and '"provides": {"grid.rowModel": ["paged", "window"]}' in real
    assert '"needs": ["tree.layout"]' in real and '"needs": ["graph.panel"]' in real


@pytest.mark.static
def test_a_pack_that_cannot_be_one_file_is_refused(tree, tmp_path):
    t = tmp_path
    write(t / "config" / "license-header.txt", HEADER)
    write(t / "elements" / "drishti_train.json", json.dumps({"elements": "9.9.9", "about": "scratch"}))
    library(t, "drishti-fa", "export function alpha() { return 'a'; }\n")
    library(t, "drishti-fb", "import { alpha } from '../../drishti-fa/src/drishti_index.js';\nexport const b = alpha;\n", requires=["drishti-fa"])
    library(t, "drishti-old", None, requires=["drishti-fb"], legacy=["drishti-fb"])           # fb's requirement fa is neither held nor required by the pack
    r = subprocess.run([sys.executable, str(BUILD), "--root", str(t), "--elements", str(t / "elements")], capture_output=True, text=True)
    assert r.returncode == 2 and "drishti-fa" in r.stderr and "requires" in r.stderr, r.stderr
