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

"""Drishti Elements packed for another application (``drishti.py elements pack``; docs/topics/installing.md (Pick libraries: two files)): a tiny static
page that loads only the two packed files draws a grid and a chart, with no Drishti server, under a strict CSP (nothing inline), and
asks for nothing but the packed files. The packing itself (dependencies, the banking exclusion, themes) is test_elements_dist.py."""
import re
import sys
from pathlib import Path

import pytest

pytestmark = pytest.mark.spread

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools" / "elements"))
import dist  # noqa: E402
import pack  # noqa: E402

ORIGIN = "http://app.test"
CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:"
TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "application/javascript", ".json": "application/json"}

PAGE = """<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>An app with Drishti Elements</title>
<link rel="stylesheet" href="vendor/drishti/drishti-elements.css">
<link rel="stylesheet" href="app.css">
<script src="vendor/drishti/drishti-elements.js"></script>
<script src="app.js" defer></script>
</head><body><h1>P&amp;L by desk</h1><div id="grid"></div><div id="chart"></div></body></html>
"""
APP_CSS = "body { background: var(--d-bg); color: var(--d-ink); font-family: var(--d-font-sans); } #grid { height: 260px; } #chart { margin-top: 12px; }\n"
APP_JS = """(function () {
  var E = window.Drishti.elements;
  var rows = [{ desk: 'Rates', pnl: 1250000 }, { desk: 'Credit', pnl: -340000 }, { desk: 'FX', pnl: 560000 }, { desk: 'Equities', pnl: 90000 }];
  try {
    var grid = new E.grid_view.Grid(document.getElementById('grid'), {
      columns: [{ field: 'desk', header: 'Desk' }, { field: 'pnl', header: 'P&L', type: 'number', format: 'amount0' }],
      rows: rows, getRowId: function (r) { return r.desk; } });
    var chart = new E.chart_core.Chart(document.getElementById('chart'),
      { kind: 'bar', title: 'P&L by desk', id: 'desk', data: { rows: rows }, x: 'desk', y: { field: 'pnl', format: 'money' } });
    window.__app = { grid: grid, chart: chart, libs: Object.keys(E.libs) };
    Promise.resolve(chart.ready).then(function () { window.__app.ready = true; }, function (e) { window.__app.error = String(e); });
  } catch (e) { window.__app = { error: String((e && e.stack) || e) }; }
})();
"""


def test_a_static_page_with_only_the_packed_files_draws_a_grid_and_a_chart(browsers, tmp_path):
    site = tmp_path / "site"
    rec = pack.pack(["grid-view", "chart-core"], site / "vendor" / "drishti", theme="light")
    assert {"drishti-kernel", "drishti-grid-view", "drishti-chart-core"} <= set(rec["libraries"]) and list(rec["libraries"])[0] == "drishti-kernel"   # deepest first
    (site / "index.html").write_text(PAGE, encoding="utf-8")
    (site / "app.css").write_text(APP_CSS, encoding="utf-8")
    (site / "app.js").write_text(APP_JS, encoding="utf-8")
    fetched: list[str] = []

    async def route(r):
        path = r.request.url[len(ORIGIN):].split("?")[0].lstrip("/") or "index.html"
        f = site / path
        if f.is_file():
            fetched.append(path)
            headers = {"content-type": TYPES.get(f.suffix, "application/octet-stream")}
            if f.suffix == ".html":
                headers["content-security-policy"] = CSP
            return await r.fulfill(status=200, body=f.read_bytes(), headers=headers)
        fetched.append(path + " 404")
        return await r.fulfill(status=404, body="")

    async def go():
        async with browsers.page(1100, 900, route=route) as pg:
            await pg.goto(ORIGIN + "/index.html")
            await pg.wait_for_function("() => window.__app && (window.__app.ready || window.__app.error)", timeout=30000)
            assert await pg.evaluate("window.__app.error || null") is None
            assert set(await pg.evaluate("window.__app.libs")) >= {"drishti-kernel", "drishti-grid-view", "drishti-chart-core"}
            assert await pg.locator("#grid [role=grid]").count() == 1
            await pg.wait_for_function("() => document.querySelectorAll('#grid [role=gridcell]').length >= 8", timeout=15000)
            cells = await pg.eval_on_selector_all("#grid [role=gridcell]", "els => els.map((e) => e.textContent.trim())")
            assert {"Rates", "Credit", "FX", "Equities"} <= set(cells)
            assert any(re.fullmatch(r"1,250,000", c) for c in cells), cells
            assert any(c.startswith(("−", "-", "(")) and "340,000" in c for c in cells), cells        # the true minus or brackets
            assert await pg.locator("#chart .dc-canvas canvas").count() >= 1
            assert await pg.evaluate("() => !!window.__app.chart.engine && window.__app.chart.engine.getOption().series[0].data.length") == 4
            light_bg = dist.themes()[dist.theme_alias("light")]["decls"]["--d-bg"]
            assert await pg.evaluate("() => getComputedStyle(document.documentElement).getPropertyValue('--d-bg').trim()") == light_bg
            assert pg.errors == [], pg.errors

    browsers.run(go(), timeout=90)
    assert all(not f.endswith(" 404") for f in fetched), fetched
    assert set(fetched) == {"index.html", "app.css", "app.js", "vendor/drishti/drishti-elements.css", "vendor/drishti/drishti-elements.js"}, fetched


def test_the_whole_pack_loads_in_a_page_without_an_error_and_registers_every_library(browsers, tmp_path):
    """3.7.0 (S0): a page that vendors the standard set (the one-file pack of every library) threw 'drishti-grid-columnar needs
    drishti-data-core' before it painted, because the pack held the columnar grid before the pack that holds the data core."""
    site = tmp_path / "site"
    rec = pack.pack(["all"], site / "vendor" / "drishti", theme="light")
    (site / "index.html").write_text("<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><title>The whole pack</title>"
                                     "<script src=\"vendor/drishti/drishti-elements.js\"></script></head><body><div id=\"g\"></div></body></html>", encoding="utf-8")

    async def route(r):
        f = site / (r.request.url[len(ORIGIN):].split("?")[0].lstrip("/") or "index.html")
        if f.is_file():
            return await r.fulfill(status=200, body=f.read_bytes(), headers={"content-type": TYPES.get(f.suffix, "application/octet-stream")})
        return await r.fulfill(status=404, body="")

    async def go():
        async with browsers.page(900, 600, route=route) as pg:
            await pg.goto(ORIGIN + "/index.html")
            libs = set(await pg.evaluate("Object.keys(window.Drishti.elements.libs)"))
            assert {"drishti-data-core", "drishti-grid-columnar", "drishti-views-makers"} <= libs, sorted(libs)
            assert set(rec["libraries"]) <= libs
            assert pg.errors == [], pg.errors

    browsers.run(go(), timeout=90)


# -- 3.5 (F1): a page served from the release tree runs the layout worker, not the on-page fallback --------------------------------------
WORKER_PAGE = """<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Dist workers</title>
<link rel="stylesheet" href="themes/drishti-theme-light.css">
<link rel="stylesheet" href="elements/drishti-graph-core/drishti_graph-core.css">
<script src="elements/drishti-kernel/drishti_kernel.js"></script>
<script src="elements/drishti-values/drishti_values.js"></script>
<script src="elements/drishti-visual/drishti_visual.js"></script>
<script src="elements/drishti-keys/drishti_keys.js"></script>
<script src="elements/drishti-resize/drishti_resize.js"></script>
<script src="elements/drishti-app/drishti_app.js"></script>
<script src="elements/drishti-inputs-core/drishti_inputs_core.js"></script>
<script src="elements/drishti-inputs-dates/drishti_inputs_dates.js"></script>
<script src="elements/drishti-inputs-code/drishti_inputs_code.js"></script>
<script src="elements/drishti-inputs-forms/drishti_inputs_forms.js"></script>
<script src="elements/drishti-inputs-more/drishti_inputs_more.js"></script>
<script src="elements/drishti-inputs-filters/drishti_inputs_filters.js"></script>
<script src="elements/drishti-chart-core/drishti_chart_core.js"></script>
<script src="elements/drishti-chart-kinds/drishti_chart_kinds.js"></script>
<script src="elements/drishti-chart-panels/drishti_chart_panels.js"></script>
<script src="elements/drishti-chart-vega/drishti_chart_vega.js"></script>
<script src="elements/drishti-maps/drishti_maps.js"></script>
<script src="elements/drishti-chart-maps/drishti_chart_maps.js"></script>
<script src="elements/drishti-tables/drishti_tables.js"></script>
<script src="elements/drishti-grid-model/drishti_grid_model.js"></script>
<script src="elements/drishti-grid-window/drishti_grid_window.js"></script>
<script src="elements/drishti-grid-view/drishti_grid_view.js"></script>
<script src="elements/drishti-grid-live/drishti_grid_live.js"></script>
<script src="elements/drishti-graph-core/drishti_graph_core.js"></script>
<script src="elements/drishti-graph-table/drishti_graph_table.js"></script>
<script src="app.js" defer></script>
</head><body><div id="g" style="height:500px"></div></body></html>
"""
WORKER_APP = """(function () {
  var E = window.Drishti.elements, N = 2500, nodes = [], edges = [];
  for (var i = 0; i < N; i++) { nodes.push({ id: 'n' + i, label: 'N' + i }); if (i) { edges.push({ source: 'n' + Math.floor(i / 2), target: 'n' + i }); } }
  window.__w = { ready: false };
  try {
    var g = new E.graph_core.Graph(document.getElementById('g'), { data: { directed: true, nodes: nodes, edges: edges }, layout: 'layered', tables: false });
    g.on('layoutDone', function () { window.__w.ready = true; window.__w.worker = !!g.lw && g.lw.usable(); });
  } catch (e) { window.__w = { ready: true, error: String((e && e.stack) || e) }; }
})();
"""


def test_a_page_from_the_release_tree_runs_the_layout_worker(browsers, tmp_path):
    out = tmp_path / "dist"
    dist.build_all(out)
    site = out / f"drishti-elements-{dist.Train().version}"
    (site / "index.html").write_text(WORKER_PAGE, encoding="utf-8")
    (site / "app.js").write_text(WORKER_APP, encoding="utf-8")
    fetched: list[str] = []

    async def route(r):
        path = r.request.url[len(ORIGIN):].split("?")[0].lstrip("/") or "index.html"
        f = site / path
        if f.is_file():
            fetched.append(path)
            headers = {"content-type": TYPES.get(f.suffix, "application/octet-stream")}
            if f.suffix == ".html":
                headers["content-security-policy"] = CSP + "; worker-src 'self'"
            return await r.fulfill(status=200, body=f.read_bytes(), headers=headers)
        fetched.append(path + " 404")
        return await r.fulfill(status=404, body="")

    async def go():
        async with browsers.page(1100, 900, route=route) as pg:
            await pg.goto(ORIGIN + "/index.html")
            await pg.wait_for_function("() => window.__w && window.__w.ready", timeout=60000)
            assert await pg.evaluate("window.__w.error || null") is None
            assert await pg.evaluate("window.__w.worker") is True               # the worker laid it out, not the page
            assert pg.errors == [], pg.errors

    browsers.run(go(), timeout=120)
    assert "elements/drishti-graph-core/drishti_graph-layout-worker.js" in fetched and "elements/drishti-graph-core/src/drishti_graph-layout-solve.js" in fetched, fetched
    assert all(not f.endswith(" 404") for f in fetched), fetched


# -- 3.5.1: a page that loads from a pack gets every lazy part and the layout worker ---------------------------------------------------------
PARTS_PAGE = """<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Pack parts</title>
<link rel="stylesheet" href="vendor/drishti/drishti-elements.css">
<script src="vendor/drishti/drishti-elements.js"></script>
<script src="app.js" defer></script>
</head><body><div id="g" style="height:400px"></div></body></html>
"""
PARTS_APP = """(function () {
  var E = window.Drishti.elements, N = 2500, nodes = [], edges = [];
  window.__p = { parts: {}, ready: false };
  var parts = ['drishti-tree-sequence', 'drishti-views-threads', 'drishti-views-board', 'drishti-inputs-approval', 'drishti-maps', 'drishti-chart-report'];
  Promise.all(parts.map(function (p) {
    return E.kernel.load(p).then(function (api) { window.__p.parts[p] = !!api; }, function (e) { window.__p.parts[p] = String(e); });
  })).then(function () {
    for (var i = 0; i < N; i++) { nodes.push({ id: 'n' + i, label: 'N' + i }); if (i) { edges.push({ source: 'n' + Math.floor(i / 2), target: 'n' + i }); } }
    var g = new E.graph_core.Graph(document.getElementById('g'), { data: { directed: true, nodes: nodes, edges: edges }, layout: 'layered', tables: false });
    g.on('layoutDone', function () { window.__p.worker = !!g.lw && g.lw.usable(); window.__p.ready = true; });
  }).catch(function (e) { window.__p.error = String((e && e.stack) || e); window.__p.ready = true; });
})();
"""


def test_a_page_loading_from_a_pack_loads_every_lazy_part_and_runs_the_layout_worker(browsers, tmp_path):
    site = tmp_path / "site"
    rec = pack.pack(["views-core", "tree-sequence", "inputs-approval", "graph-core", "chart-report", "maps", "views-threads", "views-board"], site / "vendor" / "drishti", theme="light")
    assert "fixtures/fire_cases.json" in rec["files"]
    (site / "index.html").write_text(PARTS_PAGE, encoding="utf-8")
    (site / "app.js").write_text(PARTS_APP, encoding="utf-8")
    fetched: list[str] = []

    async def route(r):
        path = r.request.url[len(ORIGIN):].split("?")[0].lstrip("/") or "index.html"
        f = site / path
        if not f.is_file() and (site / "vendor" / "drishti" / path).is_file():
            f = site / "vendor" / "drishti" / path                 # the pack's folder stands for the static root
        if f.is_file():
            fetched.append(path)
            headers = {"content-type": TYPES.get(f.suffix, "application/octet-stream")}
            if f.suffix == ".html":
                headers["content-security-policy"] = CSP + "; worker-src 'self'"
            return await r.fulfill(status=200, body=f.read_bytes(), headers=headers)
        fetched.append(path + " 404")
        return await r.fulfill(status=404, body="")

    async def go():
        async with browsers.page(1100, 900, route=route) as pg:
            await pg.goto(ORIGIN + "/index.html")
            await pg.wait_for_function("() => window.__p && window.__p.ready", timeout=60000)
            assert await pg.evaluate("window.__p.error || null") is None
            assert await pg.evaluate("window.__p.parts") == {k: True for k in (
                "drishti-tree-sequence", "drishti-views-threads", "drishti-views-board", "drishti-inputs-approval", "drishti-maps", "drishti-chart-report")}
            assert await pg.evaluate("window.__p.worker") is True
            assert pg.errors == [], pg.errors

    browsers.run(go(), timeout=120)
    assert all(not f.endswith(" 404") for f in fetched), fetched
