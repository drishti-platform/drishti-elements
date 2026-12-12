#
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
"""The host kind `report` in a real browser: three report visuals (a column chart, a combo with a second axis, a funnel) travel as host panels holding the server's
answer; the engine draws each, and the series it holds are the answer's own figures (same rows, same values as the report part builds)."""
import pytest

from test_views_browser import frame
from test_views_datasets_browser import view
from test_views_datasets_browser import run_with

pytestmark = pytest.mark.spread

ANS = {"columns": [{"name": "desk"}, {"name": "pnl"}, {"name": "var"}], "rows": [["FX", 10, 3], ["Rates", -4, 2], ["Credit", 7, 5]], "meta": {}}


def panel(pid, typ, wells):
    return {"id": pid, "kind": "host", "title": pid, "span": 12, "height": 8, "inferred": False, "empty": False,
            "data": {"kind": "report", "alt": pid, "options": {"visual": {"id": pid, "type": typ, "wells": wells, "format": {}}, "answer": ANS,
                                                               "marks": [{"value": "FX"}, {"value": "Rates"}, {"value": "Credit"}]}}}


def vm():
    return view([panel("col", "column", {"axis": ["desk"], "values": ["pnl", "var"]}), panel("cmb", "combo", {"axis": ["desk"], "values": ["pnl"], "secondary": ["var"]}),
                 panel("fun", "funnel", {"axis": ["desk"], "values": ["var"]})], {})


def test_three_report_visuals_draw_the_answers_own_figures(browsers):
    async def body(pg):
        await pg.evaluate("(v) => { window.__vm = v; }", vm())
        await pg.evaluate("() => { window.__harness.paint(window.__vm, {}); }")
        await pg.wait_for_function("""() => ['col', 'cmb', 'fun'].every((id) => { const p = window.__harness.handle.panel(id); return p && p.body.querySelectorAll('canvas').length > 0; })""", timeout=30000)
        await frame(pg)
        got = await pg.evaluate("""() => ['col', 'cmb', 'fun'].map((id) => {
          const e = window.__harness.handle.panel(id).body.querySelector('[data-r-report]'), box = e.querySelector('[role=img]'), c = window.echarts.getInstanceByDom(box);
          const o = c.getOption();
          return { type: e.dataset.type, rows: e.dataset.rows, h: box.getBoundingClientRect().height,
                   series: o.series.map((s) => [s.name, s.type, (s.data || []).map((d) => (d && typeof d === 'object' && 'value' in d ? d.value : d))]) }; })""")
        assert all(g["h"] >= 100 for g in got)
        assert [g["type"] for g in got] == ["column", "combo", "funnel"]
        assert all(g["rows"] == "3" for g in got)
        assert got[0]["series"] == [["pnl", "bar", [10, -4, 7]], ["var", "bar", [3, 2, 5]]]
        assert [s[1] for s in got[1]["series"]] == ["bar", "line"]
        assert got[2]["series"] and len(got[2]["series"]) >= 1
        await pg.evaluate("window.__harness.handle.dispose()")
    run_with(browsers, body)
