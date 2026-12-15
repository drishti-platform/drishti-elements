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
"""Two things the report page's old painter did and the views painter now does (A3b exit list 2 and 9), in a real browser under the strict CSP:

* a table whose rows carry a pick is read by the keyboard: ArrowDown on the table's region goes to the first row, the arrows move between the rows, Home and End
  go to the first and last, Enter or Space picks the focused row, and Space ticks the row of a table that selects many;
* a new ViewModel of the shape already painted (handle.update) is drawn into the frames in place: the chart and the table keep their elements, the
  figures move, and a changed shape is built from nothing."""
import pytest

from test_views_browser import ROOT, frame
from test_views_datasets_browser import PROVENANCE, run_with

pytestmark = pytest.mark.spread


def rows(names, tail=""):
    return [{"cells": [{"text": n + tail}, {"text": str(i + 1)}], "highlight": False, "path": n, "pick": n} for i, n in enumerate(names)]


def vm(values=(3, 1), names=("Alpha", "Beta", "Gamma")):
    return {"contract": "1.1", "ref": {"kind": "desk", "id": "ALL"}, "title": {"pill": "Desk", "id": "ALL", "with": None}, "strip": [], "keys": [],
            "provenance": PROVENANCE, "timings": {},
            "panels": [
                {"id": "dn", "kind": "hbar", "title": "Mix", "span": 6, "data": {"shape": "donut", "bars": [{"label": "A", "value": values[0], "text": str(values[0]), "tone": None},
                                                                                                             {"label": "B", "value": values[1], "text": str(values[1]), "tone": None}]}},
                {"id": "rows", "kind": "table", "title": "Rows", "span": 6, "data": {"columns": ["Name", "N"], "numeric": [False, True], "search": False, "expand": 0,
                                                                                         "more": "", "rows": rows(names), "total": None}}]}


PAINT = "(v) => window.__harness.paint(v, {})"


def test_the_arrows_move_between_the_rows_and_enter_or_space_picks(browsers):
    async def body(pg):
        await pg.evaluate(PAINT, vm())
        await pg.wait_for_selector("[data-panel=rows] tr[data-pick]")
        await frame(pg)
        await pg.evaluate("window.__harness.events.length = 0")
        await pg.focus("[data-panel=rows] .dv-tbl-scroll")
        for key, want in [("ArrowDown", "Alpha"), ("ArrowDown", "Beta"), ("ArrowDown", "Gamma"), ("ArrowDown", "Gamma"), ("ArrowUp", "Beta"), ("Home", "Alpha"), ("End", "Gamma")]:
            await pg.keyboard.press(key)
            assert await pg.evaluate("(() => { const R = " + ROOT + "; return R.activeElement.getAttribute('data-pick'); })()") == want, key
        await pg.keyboard.press("Enter")
        await pg.keyboard.press("ArrowUp")
        await pg.keyboard.press("Space")
        picks = [e["detail"] for e in await pg.evaluate("window.__harness.events") if e["type"] == "pick"]
        assert picks == ["Gamma", "Beta"], picks
    run_with(browsers, body)


def test_a_table_that_selects_many_is_ticked_by_space(browsers):
    async def body(pg):
        v = vm()
        v["panels"][1]["select"] = "multi"
        await pg.evaluate(PAINT, v)
        await pg.wait_for_selector("[data-panel=rows] input[data-select-row]")
        await frame(pg)
        await pg.focus("[data-panel=rows] .dv-tbl-scroll")
        await pg.keyboard.press("ArrowDown")
        await pg.keyboard.press("ArrowDown")
        await pg.keyboard.press("Space")
        assert await pg.evaluate("(() => { const R = " + ROOT + "; return [...R.querySelectorAll('[data-panel=rows] input[data-select-row]')].map((b) => b.checked); })()") == [False, True, False]
    run_with(browsers, body)


def test_a_new_view_of_the_same_shape_is_drawn_in_place(browsers):
    R = ROOT
    count = "(() => { const R = " + R + "; return R.querySelectorAll('[data-panel=rows] tbody tr').length; })()"

    async def body(pg):
        await pg.evaluate(PAINT, vm())
        await pg.wait_for_selector("[data-panel=rows] tr[data-pick]")
        await frame(pg)
        await pg.evaluate("(() => { const R = " + R + "; R.querySelector('[data-panel=dn]').setAttribute('data-mark', 'frame'); R.querySelector('[data-panel=rows] .dv-tbl-scroll').setAttribute('data-mark', 'table'); })()")
        await pg.evaluate("(v) => window.__harness.handle.update(v)", vm(values=(9, 1), names=("Alpha", "Beta", "Gamma", "Delta")))
        await pg.wait_for_function("() => " + count.replace("(() =>", "(() =>") + " === 4", timeout=30000)
        marks = await pg.evaluate("(() => { const R = " + R + "; return [R.querySelectorAll('[data-mark=frame]').length, R.querySelectorAll('[data-mark=table]').length]; })()")
        assert marks == [1, 1], marks                                # the chart's frame and the table's region are the elements they were
        assert "9" in await pg.evaluate("(() => { const R = " + R + "; return R.querySelector('[data-panel=dn]').textContent; })()")
        v3 = vm()                                                    # a changed shape (one panel fewer) is built from nothing
        v3["panels"].pop()
        await pg.evaluate("(v) => window.__harness.handle.update(v)", v3)
        await pg.wait_for_function("() => { const R = " + R + "; return !R.querySelector('[data-panel=rows]'); }", timeout=30000)
        assert await pg.evaluate("(() => { const R = " + R + "; return R.querySelectorAll('[data-mark=frame]').length; })()") == 0
    run_with(browsers, body)
