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
"""The live chart panel (Rachana 1.7 chart `last`; mock-up 2 option A) in a real browser, under the strict CSP: a chart panel over a live table draws the rows of its
window (drishti-linked-live's LiveChart), the toolbar offers the windows the panel wrote (the default pressed), a pick redraws over the window counted back from the
newest x, Pause keeps the chart and counts what came since, Resume draws it, a stale feed says so, greys the line and does not extend it, and a patch is followed."""
import pytest

from test_views_browser import frame
from test_views_datasets_browser import DRAWN, PROVENANCE, run_with

pytestmark = pytest.mark.spread

TABLES = """() => {
  const rows = [];
  for (let i = 0; i < 100; i++) { rows.push({ id: 'T-' + String(i).padStart(3, '0'), at: new Date(Date.UTC(2026, 0, 15, 10, 0, 0) + i * 5000).toISOString(), px: 100 + i % 7 }); }
  const L = window.__live = { rows: rows, asked: [], state: 'up', subs: [] };
  L.push = (p) => L.subs.forEach((s) => s.onPatch(p));
  return (ref) => ({
    page(q) { L.asked.push(q); return Promise.resolve({ rows: L.rows.slice(), total: L.rows.length, version: { epoch: 'e1', seq: 1 } }); },
    schema() { return Promise.resolve({ live: { state: L.state, reason: L.state === 'stale' ? 'No tick for 40 s.' : '' } }); },
    follow(after, keys, top, onPatch, onGap) { const sub = { onPatch: onPatch, onGap: onGap }; L.subs.push(sub); return { window() { return Promise.resolve(); }, stop() { const i = L.subs.indexOf(sub); if (i >= 0) { L.subs.splice(i, 1); } } }; }
  });
}"""

STATE = """(() => { const root = window.__harness.handle.panel('c').body, host = root.querySelector('.dv-ds-host'), el = host.querySelector('[_echarts_instance_]'),
  s = window.echarts.getInstanceByDom(el).getOption().series[0].data;
  return { n: s.length, first: s[0] && s[0].value[0], last: s[s.length - 1] && s[s.length - 1].value[0],
    status: root.querySelector('.dv-live-status').textContent, pressed: [...root.querySelectorAll('.dv-live-win')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent),
    chips: [...root.querySelectorAll('.dv-live-win')].map((b) => b.textContent), pause: root.querySelector('.dv-live-pause').textContent,
    banner: !root.querySelector('.dv-live-stale').classList.contains('dv-hide'), grey: !!root.querySelector('.dv-live-grey') }; })()"""


def vm():
    panel = {"id": "c", "kind": "chart", "title": "EURUSD mid", "span": 12, "height": 10, "inferred": False, "empty": False,
             "data": {"dataset": "ticks", "type": "line", "x": "at", "y": [{"field": "px"}], "last": {"choicesMs": [30000, 60000, 300000], "defaultMs": 60000}}}
    ds = {"ticks": {"key": ["id"], "fields": [{"name": "id", "type": "string"}, {"name": "at", "type": "datetime"}, {"name": "px", "type": "number"}],
                    "live": {"table": "ticks", "window": 600, "everyMs": 0}}}
    return {"contract": "1.7", "ref": {"kind": "desk", "id": "ALL"}, "title": {"pill": "Desk", "id": "ALL", "with": None}, "strip": [], "panels": [panel], "keys": [],
            "provenance": PROVENANCE, "timings": {}, "datasets": ds}


def tick(i):
    return "{ id: 'T-" + str(i).zfill(3) + "', at: new Date(Date.UTC(2026, 0, 15, 10, 0, 0) + " + str(i) + " * 5000).toISOString(), px: 101 }"


def test_the_live_chart_draws_the_window_pauses_and_says_when_the_feed_is_stale(browsers):
    async def body(pg):
        await pg.evaluate("(v) => window.__harness.paint(v, { tables: (" + TABLES + ")(), liveSchemaMs: 200 })", vm())
        await pg.wait_for_function(DRAWN, arg=["c"], timeout=60000)
        await frame(pg)
        s = await pg.evaluate(STATE)
        assert s["chips"] == ["30s", "1m", "5m"] and s["pressed"] == ["1m"] and s["status"] == "Live" and s["pause"] == "Pause"
        assert s["n"] == 13 and s["last"] - s["first"] == 60000          # 100 ticks 5 s apart; the newest minute (13 points, both ends)
        assert await pg.evaluate("window.__live.asked[0].limit") == 600
        await pg.click(".dv-live-win[data-ms='30000']")
        await frame(pg)
        s = await pg.evaluate(STATE)
        assert s["pressed"] == ["30s"] and s["n"] == 7 and s["last"] - s["first"] == 30000
        await pg.evaluate("() => window.__live.push({ table: 'ticks', add: [" + tick(100) + ", " + tick(101) + "] })")
        await pg.wait_for_function("() => " + STATE + ".n === 7 && " + STATE + ".last === Date.UTC(2026, 0, 15, 10, 0, 0) + 101 * 5000", timeout=10000)
        await pg.click(".dv-live-pause")
        await pg.evaluate("() => window.__live.push({ table: 'ticks', add: [" + tick(102) + "] })")
        await frame(pg)
        s = await pg.evaluate(STATE)
        assert s["status"].startswith("Paused") and "1 new" in s["status"] and s["pause"] == "Resume"
        held = s["last"]
        await pg.click(".dv-live-pause")
        await pg.wait_for_function("(h) => " + STATE + ".last > h", arg=held, timeout=10000)
        assert (await pg.evaluate(STATE))["status"] == "Live"
        await pg.evaluate("() => { window.__live.state = 'stale'; }")
        await pg.wait_for_function("() => " + STATE + ".banner", timeout=10000)
        s = await pg.evaluate(STATE)
        assert s["status"] == "Stale" and s["grey"] is True
        await pg.evaluate("window.__harness.handle.dispose()")
        assert await pg.evaluate("window.__live.subs.length") == 0
    run_with(browsers, body)
