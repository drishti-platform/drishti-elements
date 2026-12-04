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
"""A restricted Cell (contract 1.3 Cell.masked) is the one mask chip on every path drishti-views draws a cell: the strip, the title's related
entity, kv and status fields, a metric's value and delta, table cells (plain and with a draw hint), and a live patch that makes a cell
restricted or readable again; its text alternative is "Restricted: <the host's words>" and the producer's text, if any, is never drawn.
The presentations (tiles, line, chips) and drawn cells are the same chip, with producer text present."""
import pytest

from test_views_browser import ROOT, ev, frame
from test_views_datasets_browser import run_with, view

pytestmark = pytest.mark.spread

M = {"$masked": True, "reason": "desk"}


def vm():
    v = view([
        {"id": "kvs", "kind": "kv", "title": "Fields", "data": {"fields": [{"label": "Owner", "text": "SECRET-KV", "masked": M}, {"label": "Desk", "text": "Rates"}]}},
        {"id": "st", "kind": "status", "title": "Status", "data": {"fields": [{"label": "Feed", "text": "SECRET-ST", "masked": M}]}},
        {"id": "fig", "kind": "metric", "title": "Figure", "data": {"value": {"text": "SECRET-MV", "masked": M}, "delta": {"text": "SECRET-MD", "masked": M}, "unit": "k", "caption": "c"}},
        {"id": "rows", "kind": "table", "title": "Rows", "data": {"columns": ["Name", "Amount"], "numeric": [False, True], "rows": [{"cells": [{"text": "A"}, {"text": "SECRET-T", "masked": M}], "highlight": False, "path": "a"}]}},
        {"id": "trend", "kind": "table", "title": "Trend", "data": {"columns": ["Name", "Spark"], "numeric": [False, False], "rows": [{"cells": [{"text": "B"}, {"text": "1 2 3 SECRET-D", "masked": M}], "highlight": False, "path": "b"}]}}], {})
    v["contract"] = "1.3"
    v["maskReasons"] = {"desk": "restricted to the desk"}
    v["strip"] = [{"label": "Booked", "text": "SECRET-S", "masked": M}, {"label": "Open", "text": "12"}]
    v["title"] = {"pill": "Desk", "id": "ALL", "with": {"label": "Owner", "text": "SECRET-W", "masked": M}}
    v["panels"][4]["place"] = None
    v["layout"] = {"place": {"trend": {"draw": {"Spark": "spark"}}}}
    del v["datasets"]
    return v


def test_a_restricted_cell_is_the_chip_on_every_cell_path_and_its_text_is_never_drawn(browsers):
    async def body(pg):
        await pg.evaluate("(v) => window.__harness.paint(v)", vm())
        await pg.wait_for_function("() => " + ROOT + ".querySelector('[data-panel=rows] td')", timeout=30000)
        await frame(pg)
        got = await ev(pg, """{ all: R.textContent, chips: [...R.querySelectorAll('.drishti-mask')].map((e) => e.getAttribute('aria-label')),
          perPanel: ['kvs', 'st', 'fig', 'rows', 'trend'].map((p) => R.querySelectorAll('[data-panel=' + p + '] .drishti-mask').length),
          strip: R.querySelectorAll('.dv-strip .drishti-mask').length, title: R.querySelectorAll('.dv-title .drishti-mask').length }""")
        assert "SECRET" not in got["all"]
        assert got["perPanel"] == [1, 1, 2, 1, 1]                                       # kv, status, metric value and delta, table cell, a drawn cell
        assert got["strip"] == 1 and got["title"] == 1
        assert set(got["chips"]) == {"Restricted: restricted to the desk"}
        # a live patch makes a cell restricted and then readable again
        await pg.evaluate("() => window.__harness.handle.patch({ seq: 1, patches: [{ op: 'strip', index: 1, cell: { label: 'Open', text: 'SECRET-P', masked: { '$masked': true, reason: 'desk' } } }] })")
        await frame(pg)
        assert await ev(pg, "R.querySelectorAll('.dv-strip .drishti-mask').length") == 2
        assert "SECRET-P" not in await ev(pg, "R.textContent")
        await pg.evaluate("() => window.__harness.handle.patch({ seq: 2, patches: [{ op: 'strip', index: 1, cell: { label: 'Open', text: '14' } }] })")
        await frame(pg)
        assert await ev(pg, "R.querySelectorAll('.dv-strip .drishti-mask').length") == 1
        assert await ev(pg, "R.querySelector('.dv-strip').textContent.includes('14')")
        await pg.evaluate("window.__harness.handle.dispose()")
    run_with(browsers, body)

def present_vm():
    def tbl(pid, cols):
        return {"id": pid, "kind": "table", "title": pid, "data": {"columns": cols, "numeric": [False] * len(cols), "rows": [{"cells": [{"text": "SECRET-" + pid + str(i), "masked": M} for i in range(len(cols))] + [], "highlight": False, "path": pid}]}}
    v = view([tbl("tiles", ["A", "B", "C", "D", "E"]), tbl("line", ["A", "B", "C"]), tbl("chips", ["A", "B"]), tbl("drawn", ["A", "Spark", "Bul", "Strip", "Chip"])], {})
    v["contract"] = "1.3"
    v["maskReasons"] = {"desk": "restricted to the desk"}
    v["layout"] = {"place": {"tiles": {"present": "tiles", "draw": {"E": "spark"}}, "line": {"present": "line"}, "chips": {"present": "chips"},
                             "drawn": {"draw": {"Spark": "spark", "Bul": "bullet", "Strip": "strip", "Chip": "chip"}}}}
    del v["datasets"]
    return v


def test_presentations_and_drawn_cells_draw_the_one_chip_even_with_producer_text(browsers):
    async def body(pg):
        await pg.evaluate("(v) => window.__harness.paint(v)", present_vm())
        await pg.wait_for_function("() => " + ROOT + ".querySelector('[data-panel=tiles] .dv-tile')", timeout=30000)
        await frame(pg)
        got = await ev(pg, """{ all: R.textContent, dash: ['tiles', 'line', 'chips'].map((p) => R.querySelector('[data-panel=' + p + ']').textContent.includes('\u2014')),
          per: ['tiles', 'line', 'chips', 'drawn'].map((p) => R.querySelectorAll('[data-panel=' + p + '] .drishti-mask').length),
          drawn: R.querySelectorAll('[data-panel=drawn] [data-draw]').length }""")
        assert "SECRET" not in got["all"]
        assert got["dash"] == [False, False, False]
        assert got["per"] == [5, 3, 1, 5]            # every restricted cell, none skipped; chips show the first column's chip
        assert got["drawn"] == 0                        # a restricted cell is never drawn as a spark, bullet, strip or chip
        await pg.evaluate("window.__harness.handle.dispose()")
    run_with(browsers, body)


def secret_table_vm():
    m = {"$masked": True, "reason": "desk"}
    rows = [{"cells": [{"text": "SECRET-ROW", "masked": m}, {"text": "9,999 SECRET", "masked": m}], "path": "s",
             "children": [{"cells": [{"text": "SECRET-KID", "masked": m}, {"text": "5,000 SECRET", "masked": m}], "path": "s/k"}]},
            {"cells": [{"text": "Open"}, {"text": "10"}], "path": "o"}, {"cells": [{"text": "Other"}, {"text": "20"}], "path": "p"}]
    v = view([{"id": "t", "kind": "table", "title": "Rows", "select": "multi", "data": {"columns": ["Name", "Amount"], "numeric": [False, True], "search": True, "rows": rows}}], {})
    del v["datasets"]
    v["contract"] = "1.4"
    v["maskReasons"] = {"desk": "restricted to the desk"}
    return v


def test_the_producer_text_of_a_masked_table_cell_never_reaches_the_funnel_the_labels_the_chart_or_the_sort_and_search(browsers):
    async def body(pg):
        await pg.evaluate("(v) => window.__harness.paint(v, { tableTools: { filters: true, chart: true } })", secret_table_vm())
        await pg.wait_for_selector("[data-panel=t] tbody tr", timeout=30000)
        await frame(pg)
        assert "SECRET" not in await ev(pg, "R.innerHTML")                                   # the DOM, its attributes (aria-labels, titles) included
        labels = await ev(pg, "[...R.querySelectorAll('[data-panel=t] [aria-label]')].map((e) => e.getAttribute('aria-label'))")
        assert any(x.startswith("Select Restricted") for x in labels) and any(x.startswith(("Open Restricted", "Close Restricted")) for x in labels), labels   # select box and the tree row's twisty
        for col in (0, 1):                                                                    # the funnel lists the mask words, never the text
            await ev(pg, "R.querySelector('[data-funnel=\"%d\"]').click()" % col)
            await pg.wait_for_selector('.dv-cf', timeout=10000)
            items = await ev(pg, "[...R.querySelectorAll('.dv-cf .dv-cf-item')].map((l) => l.textContent)")
            assert items and not any("SECRET" in i for i in items) and any(i.startswith("Restricted") for i in items), items
            assert "SECRET" not in await ev(pg, "R.innerHTML")
            await pg.keyboard.press("Escape")
        for col in (0, 1):                                                                    # sort is no oracle: the masked rows read as empty
            await ev(pg, "R.querySelectorAll('[data-panel=t] .dv-sort')[%d].click()" % col)
            assert "SECRET" not in await ev(pg, "R.innerHTML")
        await pg.fill("[data-panel=t] .dv-filter", "secret")                                  # search is no oracle: nothing matches
        await frame(pg)
        assert await ev(pg, "R.querySelectorAll('[data-panel=t] tbody tr:not(.dv-empty-row)').length") == 0
        await pg.fill("[data-panel=t] .dv-filter", "9,999")
        await frame(pg)
        assert await ev(pg, "R.querySelectorAll('[data-panel=t] tbody tr:not(.dv-empty-row)').length") == 0
        await pg.fill("[data-panel=t] .dv-filter", "")
        await frame(pg)
        await ev(pg, "R.querySelector('[data-funnel=\"1\"]').click()")                        # a condition is no oracle: "> 100" keeps neither masked row
        await pg.wait_for_selector('.dv-cf', timeout=10000)
        await ev(pg, "(() => { const c = R.querySelector('.dv-cf-cond'); c.value = '> 1'; R.querySelector('.dv-cf-ok').click(); })()")
        await frame(pg)
        assert await ev(pg, "[...R.querySelectorAll('[data-panel=t] tbody tr')].map((r) => r.textContent.includes('Restricted'))") == [False, False]
        await ev(pg, "R.querySelector('.dv-cf-clear').click()")
        await ev(pg, "R.querySelector('[data-chart-table]').click()")
        await pg.wait_for_function("() => { const d = " + ROOT + ".querySelector('dialog.dc-tc'); return d && d.open; }", timeout=30000)
        await ev(pg, "R.querySelector('.dc-tc .dc-tool[data-tool=table]').click()")
        await frame(pg)
        assert "SECRET" not in await ev(pg, "R.innerHTML + R.querySelector('dialog.dc-tc').textContent")   # the chart's table and everything around it
        await pg.keyboard.press("Escape")
    run_with(browsers, body)
