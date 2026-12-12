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
"""A surface panel's Heatmap / 3D toggle in a real browser, painted by drishti-views with NO host `gl` option (the console's way): 3D draws with
the vendored ECharts GL; where it cannot, the panel says why in words and shows the heatmap."""
import pytest
from test_views_browser import ORIGIN, PAGE, ROOT, router

pytestmark = pytest.mark.spread

VIEW = {"contract": "1.0", "ref": {"kind": "surface", "id": "EQV-MRDN"}, "title": {"pill": "Surface", "id": "EQV-MRDN"},
        "panels": [{"id": "su", "kind": "surface", "data": {"x": ["1M", "3M", "1Y"], "y": ["90", "100", "110"], "z": [[0.3, 0.25, 0.2], [0.28, 0.24, 0.2], [0.27, 0.23, 0.21]], "min": 0.2, "max": 0.3}}]}
SERIES = "(() => { const R = " + ROOT + ", el = R.querySelector('[data-panel=su] [data-r-chart]'), c = el && window.echarts && window.echarts.getInstanceByDom(el); return c ? c.getOption().series[0].type : null; })()"
NOTE = "(() => { const n = " + ROOT + ".querySelector('[data-panel=su] .dv-surface-note'); return n ? n.textContent : null; })()"


def _run(browsers, body):
    async def go():
        async with browsers.page(1440, 950, route=router()) as pg:
            await pg.goto(ORIGIN + PAGE + "?view=V001")
            await pg.wait_for_function("() => window.__harness && window.__harness.ready", timeout=30000)
            await body(pg)
    browsers.run(go(), timeout=120)


def test_the_3d_button_draws_a_surface_with_no_host_gl_option(browsers):
    async def body(pg):
        await pg.evaluate("(v) => window.__harness.paint(v, { validate: 'off' })", VIEW)
        await pg.wait_for_function("() => " + SERIES + " === 'heatmap'", timeout=30000)
        await pg.evaluate("() => " + ROOT + ".querySelector('[data-surface-view=\"3d\"]').click()")
        await pg.wait_for_function("() => " + SERIES + " === 'surface'", timeout=30000)
        assert await pg.evaluate('() => ' + NOTE) is None                       # 3D drew: nothing to explain
    _run(browsers, body)


def test_where_3d_cannot_draw_the_panel_says_why_in_words(browsers):
    async def body(pg):
        await pg.evaluate("(v) => window.__harness.paint(v, { validate: 'off', gl: () => Promise.reject(new Error('WebGL is switched off in this browser')) })", VIEW)
        await pg.wait_for_function("() => " + SERIES + " === 'heatmap'", timeout=30000)
        await pg.evaluate("() => " + ROOT + ".querySelector('[data-surface-view=\"3d\"]').click()")
        await pg.wait_for_function("() => !!" + NOTE, timeout=30000)
        words = await pg.evaluate('() => ' + NOTE)
        assert "3D could not be drawn" in words and "WebGL is switched off" in words, words
        await pg.evaluate("() => " + ROOT + ".querySelector('[data-surface-view=\"heatmap\"]').click()")
        await pg.wait_for_function("() => !" + NOTE, timeout=30000)   # back on the heatmap: the words go
    _run(browsers, body)
