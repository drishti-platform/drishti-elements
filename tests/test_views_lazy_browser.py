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
"""Lazy panels (ViewModel contract 1.4, `load: "visible"`) in a real browser: a panel with no data draws its frame with the loading words and
is bound (one host.bind call with panels: [ids]) the first time it is within 200 px of the viewport; the panels that come near together go in
one call, each id once; with options.eager every panel is bound at once."""
import pytest

from test_views_browser import ROOT, ev, frame
from test_views_datasets_browser import view
from test_views_datasets_browser import run_with

pytestmark = pytest.mark.spread

N = 30


def vm():
    panels = [{"id": "p%02d" % i, "kind": "kv", "title": "Panel %d" % i, "span": 12, "height": 8, "load": "visible", "inferred": False, "empty": False} for i in range(N)]
    return view(panels, {})


FILL = """(opts) => { window.__asked = [];
  const host = { bind: (req) => { window.__asked.push(req.panels.slice()); const v = JSON.parse(JSON.stringify(window.__vm));
    v.panels.forEach((p) => { if (req.panels.indexOf(p.id) >= 0) { p.data = { fields: [{ label: 'Id', text: p.id }] }; } }); return Promise.resolve(v); } };
  window.__harness.paint(window.__vm, Object.assign({ host: host }, opts)); }"""


def test_a_panel_is_bound_when_near_the_viewport_each_id_once_and_together_in_one_call(browsers):
    async def body(pg):
        await pg.evaluate("(v) => { window.__vm = v; }", vm())
        await pg.evaluate(FILL, {})
        await pg.wait_for_function("() => window.__asked.length > 0", timeout=30000)
        await frame(pg)
        first = await pg.evaluate("window.__asked")
        flat = [i for c in first for i in c]
        assert 0 < len(flat) < N and "p00" in flat                                       # the first screen only
        assert all(len(c) >= 1 for c in first)
        states = await ev(pg, "[...R.querySelectorAll('[data-panel]')].map((e) => e.dataset.state)")
        assert states.count("lazy") > 0 and states[0] == "ready"
        assert "Loading" in await ev(pg, "R.querySelector('[data-state=lazy]').textContent")
        n0 = len(flat)
        await pg.evaluate("window.scrollTo(0, document.documentElement.scrollHeight)")
        await pg.wait_for_function("(n) => window.__asked.flat().length > n", arg=n0, timeout=30000)
        await frame(pg)
        everything = await pg.evaluate("window.__asked.flat()")
        assert len(everything) == len(set(everything))                                   # each id once
        assert "p29" in everything
        await pg.evaluate("window.__harness.handle.dispose()")
    run_with(browsers, body)


def test_eager_binds_every_panel_at_once(browsers):
    async def body(pg):
        await pg.evaluate("(v) => { window.__vm = v; }", vm())
        await pg.evaluate(FILL, {"eager": True})
        await pg.wait_for_function("() => window.__asked.flat().length >= 30", timeout=30000)
        assert len(await pg.evaluate("window.__asked")) == 1
        await pg.evaluate("window.__harness.handle.dispose()")
    run_with(browsers, body)
