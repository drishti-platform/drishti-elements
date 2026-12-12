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
# See the LICENSE file in the root of this repository.
"""The explorer (Rachana 1.7 `pivot` on a live panel; mock-up 3 option A) in a real browser, under the strict CSP: a live panel with `pivot` shows the field bar (Rows and
Columns chips from the pivot, the fields to add), the grid pivots the window it follows, the chips regroup it at once (move, remove, add; the keyboard moves a chip),
Grid / Chart / Both is the reader's switch, the chart draws the pivot's own figures, a patch of the live table moves the figures, and the page says the pivot is of the
followed window."""
import pytest

from test_views_browser import frame
from test_views_datasets_browser import DRAWN, PROVENANCE, run_with

pytestmark = pytest.mark.spread

TABLES = """() => {
  const rows = [], desks = ['Rates', 'FX', 'Credit'], ccy = ['USD', 'EUR'];
  for (let i = 0; i < 12; i++) { rows.push({ id: 'T-' + String(i).padStart(3, '0'), desk: desks[i % 3], ccy: ccy[i % 2], qty: 10 * (i + 1) }); }
  const L = window.__live = { rows: rows, subs: [] };
  L.push = (p) => L.subs.forEach((s) => s.onPatch(p));
  return (ref) => ({
    page(q) { return Promise.resolve({ rows: L.rows.slice(), total: L.rows.length, version: { epoch: 'e1', seq: 1 } }); },
    schema() { return Promise.resolve({ live: { state: 'up' } }); },
    follow(after, keys, top, onPatch, onGap) { const sub = { onPatch: onPatch, onGap: onGap }; L.subs.push(sub); return { window() { return Promise.resolve(); }, stop() { const i = L.subs.indexOf(sub); if (i >= 0) { L.subs.splice(i, 1); } } }; }
  });
}"""

PANEL = "window.__harness.handle.panel('x').body"
CHIPS = "(() => { const b = " + PANEL + "; const names = (i) => [...b.querySelectorAll('.dv-ex-row')[i].querySelectorAll('.dv-ex-chipname')].map((c) => c.textContent); " \
        "return { rows: names(0), cols: names(1), view: b.querySelector('.dv-ex').getAttribute('data-explorer'), pressed: [...b.querySelectorAll('.dv-ex-view')].filter((x) => x.getAttribute('aria-pressed') === 'true').map((x) => x.textContent), " \
        "note: b.querySelector('.dv-ex-note').textContent, status: b.querySelector('.dv-ex-status').textContent, " \
        "adds: [...b.querySelectorAll('.dv-ex-row')[0].querySelectorAll('.dv-ex-add option')].map((o) => o.textContent) }; })()"


def vm():
    panel = {"id": "x", "kind": "live", "title": "Explorer", "span": 12, "height": 12, "inferred": False, "empty": False,
             "data": {"dataset": "t", "columns": [{"field": "id"}, {"field": "desk"}, {"field": "ccy"}, {"field": "qty"}],
                      "pivot": {"rows": ["desk"], "columns": ["ccy"], "values": [{"field": "qty", "agg": "sum"}], "chart": "bar"}}}
    ds = {"t": {"key": ["id"], "fields": [{"name": "id", "type": "string"}, {"name": "desk", "type": "string", "label": "Desk"}, {"name": "ccy", "type": "string", "label": "Currency"},
                                          {"name": "qty", "type": "number", "label": "Qty"}], "live": {"table": "trades", "window": 200}}}
    return {"contract": "1.7", "ref": {"kind": "desk", "id": "ALL"}, "title": {"pill": "Desk", "id": "ALL", "with": None}, "strip": [], "panels": [panel], "keys": [],
            "provenance": PROVENANCE, "timings": {}, "datasets": ds}


def test_the_explorer_regroups_the_followed_window_and_draws_its_chart(browsers):
    async def body(pg):
        await pg.evaluate("(v) => window.__harness.paint(v, { tables: (" + TABLES + ")() })", vm())
        await pg.wait_for_function(DRAWN, arg=["x"], timeout=60000)
        await frame(pg)
        s = await pg.evaluate(CHIPS)
        assert s["rows"] == ["Desk"] and s["cols"] == ["Currency"] and s["view"] == "grid" and s["pressed"] == ["Grid"] and s["status"] == "Live frame"
        assert "followed window" in s["note"] and "5,000" in s["note"] and "never the whole table" in s["note"]
        assert s["adds"] == ["+ field"] or "Id" in s["adds"] or "id" in s["adds"]
        txt = await pg.evaluate("() => " + PANEL + ".textContent")
        assert "Rates" in txt and "USD" in txt
        await pg.click(".dv-ex-row:nth-of-type(1) .dv-ex-chipx")             # Desk off the rows
        await frame(pg)
        assert (await pg.evaluate(CHIPS))["rows"] == []
        await pg.select_option(".dv-ex-row:nth-of-type(1) .dv-ex-add", "desk")
        await frame(pg)
        assert (await pg.evaluate(CHIPS))["rows"] == ["Desk"]
        await pg.select_option(".dv-ex-row:nth-of-type(1) .dv-ex-add", "id")     # a second level: id under desk
        await frame(pg)
        assert (await pg.evaluate(CHIPS))["rows"] == ["Desk", "id"]
        await pg.focus(".dv-ex-row:nth-of-type(1) .dv-ex-chip:nth-of-type(3) .dv-ex-chipname")   # keyboard: Left moves the chip toward the front
        await pg.keyboard.press("ArrowLeft")
        await frame(pg)
        assert (await pg.evaluate(CHIPS))["rows"] == ["id", "Desk"]
        await pg.click(".dv-ex-row:nth-of-type(1) .dv-ex-chip:nth-of-type(2) .dv-ex-chipx")  # drop the id level again
        await frame(pg)
        assert (await pg.evaluate(CHIPS))["rows"] == ["Desk"]
        await pg.click(".dv-ex-view[data-view='chart']")
        await pg.wait_for_function("() => " + PANEL + ".querySelector('.dv-ex-chart canvas')", timeout=20000)
        got = await pg.evaluate("() => { const b = " + PANEL + ", c = window.echarts.getInstanceByDom(b.querySelector('.dv-ex-chart [_echarts_instance_]')); const o = c.getOption(); return { hostHidden: b.querySelector('.dv-ds-host').classList.contains('dv-hide'), series: o.series.map((s) => (s.data || []).map((d) => (d && typeof d === 'object' && 'value' in d ? d.value : d))), view: b.querySelector('.dv-ex').getAttribute('data-explorer') }; }")
        assert got["hostHidden"] is True and got["view"] == "chart"
        flat = sorted(sum([sum(s) for s in got["series"]], 0) for _ in [0])
        assert flat == [780]                                                        # 10 + 20 + ... + 120: the pivot's own figures, nothing added up in the page
        await pg.click(".dv-ex-view[data-view='both']")
        await frame(pg)
        assert await pg.evaluate("() => !" + PANEL + ".querySelector('.dv-ds-host').classList.contains('dv-hide') && !" + PANEL + ".querySelector('.dv-ex-chart').classList.contains('dv-hide')")
        await pg.evaluate("() => window.__live.push({ table: 'trades', add: [{ id: 'T-100', desk: 'Rates', ccy: 'USD', qty: 1000 }] })")
        await pg.wait_for_function("() => { const b = " + PANEL + ", c = window.echarts.getInstanceByDom(b.querySelector('.dv-ex-chart [_echarts_instance_]')); return c && c.getOption().series.reduce((t, s) => t + (s.data || []).reduce((u, d) => u + (+((d && typeof d === 'object' && 'value' in d) ? d.value : d) || 0), 0), 0) === 1780; }", timeout=20000)
        await pg.evaluate("window.__harness.handle.dispose()")
        assert await pg.evaluate("window.__live.subs.length") == 0
    run_with(browsers, body)
