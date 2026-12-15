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
"""The feed chip (Dataset.feed, contract 1.6) in a real browser under the strict CSP: a grid, a chart and a live chart over a dataset whose feed is waiting, stale
or off carry one chip in the head with the reason as its title; a live feed, a dataset with no feed and a table panel carry none."""
import pytest

from test_views_browser import frame
from test_views_datasets_browser import DRAWN, PROVENANCE, run_with

pytestmark = pytest.mark.spread

FIELDS = [{"name": "id", "type": "string"}, {"name": "px", "type": "number"}]
FEEDS = {"w": {"state": "waiting", "reason": "not opened yet"}, "s": {"state": "stale", "since": "2026-12-14T10:00:00Z", "reason": "no message for 40 s"},
         "o": {"state": "off", "reason": "MCP is off (drishti.mcp.enabled)"}, "l": {"state": "live", "since": "2026-12-14T10:00:00Z"}, "n": None}
TAGS = """() => { const out = {};
  ['pw', 'ps', 'po', 'pl', 'pn'].forEach((id) => { const c = window.__harness.handle.panel(id).element.querySelector('.dv-panel-tags .dv-feed');
    out[id] = c ? { text: c.textContent, title: c.getAttribute('title'), cls: c.className, chip: c.classList.contains('dv-chip') } : null; });
  return out; }"""


def vm():
    def ds(name):
        d = {"key": ["id"], "fields": FIELDS, "rows": [{"id": "a", "px": 1.0}, {"id": "b", "px": 2.0}]}
        if FEEDS[name]:
            d["feed"] = FEEDS[name]
        return d
    kinds = {"w": "grid", "s": "chart", "o": "grid", "l": "grid", "n": "grid"}
    panels = []
    for n, kind in kinds.items():
        data = {"dataset": n, "columns": [{"field": "id"}, {"field": "px"}]} if kind == "grid" else {"dataset": n, "type": "bar", "x": "id", "y": [{"field": "px"}]}
        panels.append({"id": "p" + n, "kind": kind, "title": "Feed " + n, "span": 6, "height": 8, "inferred": False, "empty": False, "data": data})
    return {"contract": "1.6", "ref": {"kind": "desk", "id": "ALL"}, "title": {"pill": "Desk", "id": "ALL", "with": None}, "strip": [], "panels": panels, "keys": [],
            "provenance": PROVENANCE, "timings": {}, "datasets": {n: ds(n) for n in kinds}}


def test_a_panel_over_a_feed_that_is_not_live_says_so_in_one_chip(browsers):
    async def body(pg):
        await pg.evaluate("(v) => window.__harness.paint(v, {})", vm())
        await pg.wait_for_function(DRAWN, arg=["pw", "ps", "po", "pl", "pn"], timeout=60000)
        await frame(pg)
        t = await pg.evaluate(TAGS)
        assert t["pw"]["text"] == "Feed waiting" and t["pw"]["title"] == "not opened yet" and t["pw"]["chip"] and "dv-t-warn" in t["pw"]["cls"]
        assert t["ps"]["text"] == "Feed stale" and t["ps"]["title"] == "no message for 40 s" and "dv-t-warn" in t["ps"]["cls"]
        assert t["po"]["text"] == "Feed off" and t["po"]["title"] == "MCP is off (drishti.mcp.enabled)" and "dv-t-muted" in t["po"]["cls"]
        assert t["pl"] is None and t["pn"] is None
    run_with(browsers, body)
