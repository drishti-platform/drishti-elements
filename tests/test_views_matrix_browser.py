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
"""The pivot's matrix layout (language 1.7, contract 1.7): several figures in a cell, two across fields, the figures on rows, and the Sutra's stepped layout. The painter arranges
the cells the server wrote (every cell, subtotal and total is a `Cell.text`); nothing is added up in the page."""
import pytest
from test_views_browser import ev, run

pytestmark = pytest.mark.spread


def cell(t):
    return {"text": t}


def row(label, path, cells, tots, group):
    return {"label": label, "cells": [cell(t) for t in cells], "values": [float(t) if t else None for t in cells], "rowTotals": [cell(t) for t in tots], "path": path, "group": group}


VIEW = {
    "ref": {"kind": "record", "id": "m"}, "title": {"id": "m", "pill": None, "with": None}, "strip": [], "keys": [], "provenance": [], "contract": "1.7",
    "panels": [{
        "id": "mx", "kind": "pivot", "title": "Matrix", "area": "main", "inferred": False,
        "data": {"by": "book › desk", "columns": ["USD", "EUR"], "agg": "none", "heat": False, "more": 0, "levels": ["book", "desk"], "expand": 99, "across": "ccy",
                 "stepped": False, "measures": ["MTM", "DV01"],
                 "rows": [row("A", ["A"], ["17", "4", "5", "2"], ["22", "6"], True), row("FX", ["A", "FX"], ["10", "1", "5", "2"], ["15", "3"], False),
                          row("B", ["B"], ["1", "4", "", ""], ["1", "4"], False)],
                 "totals": [cell(t) for t in ["18", "8", "5", "2", "23", "10"]]},
    }],
}


def test_the_figures_of_several_values_sit_side_by_side_under_each_column(browsers):
    async def body(pg):
        await pg.evaluate("(v) => window.__harness.paint(v)", VIEW)
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelector('[data-panel=mx] table')", timeout=60000)
        heads = await ev(pg, "[...R.querySelectorAll('[data-panel=mx] thead tr')].map((t) => [...t.children].map((c) => c.textContent))")
        assert heads[-1][-6:] == ["MTM", "DV01", "MTM", "DV01", "MTM", "DV01"], heads
        assert ["USD", "EUR", "Total"] == [t for t in heads[-2] if t][-3:], heads
        first = await ev(pg, "[...R.querySelectorAll('[data-panel=mx] tbody tr')[0].children].map((c) => c.textContent)")
        assert first[-6:] == ["17", "4", "5", "2", "22", "6"], first
        foot = await ev(pg, "[...R.querySelector('[data-panel=mx] tfoot tr').children].map((c) => c.textContent)")
        assert foot[-6:] == ["18", "8", "5", "2", "23", "10"], foot
        assert await ev(pg, "R.querySelector('[data-panel=mx] thead tr:last-child').querySelectorAll('th')[0].textContent") == "book"   # stepped: false opens as a column per level
        assert await ev(pg, "R.querySelectorAll('[data-panel=mx] thead tr:last-child th').length") > 6 + 1
    run(browsers, body, "view=V001")


def test_the_figures_on_rows_make_a_line_for_each_value(browsers):
    async def body(pg):
        v = {**VIEW, "panels": [{**VIEW["panels"][0], "data": {**VIEW["panels"][0]["data"], "valuesOn": "rows", "stepped": True}}]}
        await pg.evaluate("(v) => window.__harness.paint(v)", v)
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelector('[data-panel=mx] table')", timeout=60000)
        lines = await ev(pg, "[...R.querySelectorAll('[data-panel=mx] tbody tr')].map((t) => [...t.children].map((c) => c.textContent).join('|'))")
        assert lines[0].endswith("MTM|17|5|22") and lines[1] == "DV01|4|2|6", lines
    run(browsers, body, "view=V001")
