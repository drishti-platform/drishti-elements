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
(Gaps in the homes lane's presentations, tiles, line and chips, are listed in docs/changelog-fragments/V.md for the lead.)"""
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
