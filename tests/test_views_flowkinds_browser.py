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
"""The flow kinds of ViewModel contract 1.4 (spans, sequence, thread, board) in a real browser under the strict CSP: a view with the four panels
paints each inside the shadow root with the component's styles applied (a part's sheet is adopted there); a rows patch reaches each by
transaction, without a new mount; a row click fires the panel's row event as a grid does; a restricted value is the one chip; a panel that names a
field its dataset does not have says so in words."""
import pytest

from test_views_browser import ROOT, ev, frame
from test_views_datasets_browser import run_with, view

pytestmark = pytest.mark.spread

M = {"$masked": True, "reason": "desk"}


def f(*names):
    return [{"name": n, "type": "string"} for n in names]


def vm():
    v = view([
        {"id": "trace", "kind": "spans", "title": "Trace", "span": 12, "height": 9, "data": {"dataset": "sp", "id": "id", "start": "s", "end": "e", "parent": "p", "label": "label", "status": "st", "mode": "tree"}},
        {"id": "seq", "kind": "sequence", "title": "Sequence", "span": 12, "height": 9, "data": {"dataset": "ev", "id": "id", "from": "a", "to": "b", "at": "at", "label": "label", "status": "st",
                                                                                           "critical": "crit", "statuses": {"denied": {"label": "Denied", "tone": "bad", "line": "dashed", "end": "cross"}}}},
        {"id": "talk", "kind": "thread", "title": "Thread", "span": 12, "height": 9, "data": {"dataset": "msgs", "id": "id", "author": "who", "at": "at", "body": "body", "thread": "t", "state": "st",
                                                                                         "states": {"open": {"label": "Open", "tone": "accent", "glyph": "o"}}}},
        {"id": "kan", "kind": "board", "title": "Board", "span": 12, "height": 9, "data": {"dataset": "cards", "id": "id", "column": "col", "title": "title",
                                                                                      "columns": [{"value": "todo", "label": "To do"}, {"value": "done", "label": "Done"}]}},
        {"id": "bad", "kind": "thread", "title": "Bad", "span": 12, "data": {"dataset": "msgs", "id": "id", "author": "nobody", "at": "at", "body": "body"}}],
        {
            "sp": {"key": ["id"], "fields": f("id", "label", "p", "st") + [{"name": "s", "type": "number"}, {"name": "e", "type": "number"}],
                   "rows": [{"id": "r", "label": "run", "s": 0, "e": 100, "st": "ok"}, {"id": "c", "label": M, "p": "r", "s": 10, "e": 60, "st": "ok"}]},
            "ev": {"key": ["id"], "fields": f("id", "a", "b", "label", "st") + [{"name": "at", "type": "number"}, {"name": "crit", "type": "boolean"}],
                   "rows": [{"id": "e1", "a": "x", "b": "y", "at": 1, "label": "ask", "st": "ok", "crit": True}, {"id": "e2", "a": "y", "b": "x", "at": 2, "label": "refused", "st": "denied"}]},
            "msgs": {"key": ["id"], "fields": f("id", "who", "at", "body", "t", "st"),
                     "rows": [{"id": "m1", "who": "Ann", "at": "2026-12-01T09:00:00Z", "body": "hello <img src=x onerror=1>", "t": "T", "st": "open"}, {"id": "m2", "who": M, "at": "2026-12-01T09:05:00Z", "body": M, "t": "T"}]},
            "cards": {"key": ["id"], "fields": f("id", "col", "title"), "rows": [{"id": "k1", "col": "todo", "title": "one"}, {"id": "k2", "col": "todo", "title": M}, {"id": "k3", "col": "done", "title": "three"}]},
        })
    v["contract"] = "1.4"
    v["maskReasons"] = {"desk": "restricted to the desk"}
    return v


def test_the_four_flow_kinds_paint_styled_follow_patches_and_fire_the_row_event(browsers):
    async def body(pg):
        await pg.evaluate("(v) => { window.__harness.paint(v); window.__selects = []; }", vm())
        await pg.wait_for_function("() => { const R = " + ROOT + "; return R.querySelector('[data-panel=trace] .ds-row') && R.querySelector('[data-panel=seq] .dq') && R.querySelector('[data-panel=talk] .dv-th-msg') && R.querySelector('[data-panel=kan] .dv-bd-card'); }", timeout=60000)
        await frame(pg)
        got = await ev(pg, """({ states: ['trace', 'seq', 'talk', 'kan', 'bad'].map((p) => R.querySelector('[data-panel=' + p + ']').dataset.state),
          th: getComputedStyle(R.querySelector('.dv-th-scroll')).borderTopWidth, bd: getComputedStyle(R.querySelector('.dv-bd-heads')).display,
          seqcss: getComputedStyle(R.querySelector('[data-panel=seq] .dq')).display, chips: [...R.querySelectorAll('[data-panel] .drishti-mask')].map((e) => e.closest('[data-panel]').dataset.panel),
          text: R.querySelector('[data-panel=talk]').textContent, bad: R.querySelector('[data-panel=bad]').textContent })""")
        assert got["states"][:4] == ["ready"] * 4
        assert got["th"] != "0px" and got["bd"] == "grid" and got["seqcss"] != "inline"                       # the parts' sheets are in the shadow root
        for p in ("trace", "talk", "kan"):
            assert p in got["chips"]                                                                          # a restricted value is the chip
        assert "<img src=x" in got["text"] and "hello" in got["text"]                                         # words, never markup
        assert 'no field "nobody"' in got["bad"] or "has no field" in got["bad"]
        # a rows patch reaches each by transaction: the component is not made again
        await pg.evaluate("""() => { const H = window.__harness.handle; window.__kept = ['talk', 'kan'].map((p) => H.panel(p).body.querySelector('.dv-th, .dv-bd'));
          H.patch({ seq: 1, generation: 0, patches: [{ op: 'rows', dataset: 'msgs', add: [{ id: 'm3', who: 'Bob', at: '2026-12-01T09:10:00Z', body: 'later', t: 'T' }] },
                                                  { op: 'rows', dataset: 'cards', update: [{ id: 'k1', col: 'done' }] }, { op: 'rows', dataset: 'sp', add: [{ id: 'n', label: 'new', p: 'r', s: 70, e: 90, st: 'ok' }] }] }); }""")
        await frame(pg)
        same = await ev(pg, """({ msgs: R.querySelectorAll('[data-panel=talk] .dv-th-msg').length, same: [R.querySelector('[data-panel=talk] .dv-th'), R.querySelector('[data-panel=kan] .dv-bd')].every((e, i) => e === window.__kept[i]),
          done: [...R.querySelectorAll('[data-panel=kan] .dv-bd-cell[data-column=done] .dv-bd-card')].map((e) => e.dataset.id) })""")
        assert same["msgs"] == 3 and same["same"] and same["done"] == ["k1", "k3"]
        # a row click fires the panel's row event (as a grid does)
        await pg.evaluate("() => { window.__harness.handle.on('select', (e) => window.__selects.push(e.detail)); }")
        await pg.locator("[data-panel=talk] .dv-th-msg").first.click()
        await frame(pg)
        sel = await pg.evaluate("window.__selects")
        assert sel and sel[0]["panel"] == "talk" and sel[0]["keys"] == ["m1"] and sel[0]["dataset"] == "msgs"
        await pg.evaluate("window.__harness.handle.dispose()")
    run_with(browsers, body)
