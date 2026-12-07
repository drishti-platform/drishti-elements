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
"""A view streamed panel by panel in a real browser (strict CSP, shadow root off so the page can measure): the places reserved by a skeleton keep the
height a panel will have, so drawing the panels moves nothing below the stream (no layout jump); a panel drawn again keeps its element; an error
is said as text in the panel's place; done clears the busy mark and takes away places nobody filled; the limits refuse in words."""
import pytest

import test_views_browser as views_page
from test_views_browser import ORIGIN, PAGE, READY, frame, router

pytestmark = pytest.mark.spread

VM = """{ contract: '1.0', ref: { kind: 'book', id: 'RATES' }, title: { pill: 'Book', id: 'RATES' }, strip: [], keys: [], timings: {},
  provenance: { layout: 'made-up', fingerprint: null, source: 's', generation: 1, fetchedAt: '2026-11-19T09:30:00Z', live: false, businessDate: '2026-11-19', updatedAt: null, staleAfter: null, stale: false, sutra: null, masked: 0, maskedPanels: [] },
  panels: [{ id: 'sum', kind: 'kv', title: 'Summary', area: 'main', inferred: false, empty: false, data: { fields: [{ label: 'Book', text: 'RATES' }] } }] }"""


def panel(pid, title):
    return "{ id: '%s', kind: 'kv', title: '%s', area: 'main', inferred: false, empty: false, data: { fields: [{ label: 'k', text: 'v' }] } }" % (pid, title)


def test_a_view_streams_panel_by_panel_with_no_layout_jump(browsers):
    async def go():
        async with browsers.page(1200, 900, route=router()) as pg:
            await pg.goto(ORIGIN + PAGE + "?view=V001&shadow=0")
            await pg.wait_for_function(READY, timeout=30000)
            await pg.evaluate("""async () => { await window.__harness.paint(%s, { shadow: false });
              const s = document.createElement('div'); s.id = 'below'; s.textContent = 'below'; document.body.appendChild(s); }""" % VM)
            await frame(pg)
            await pg.evaluate("() => window.__harness.handle.patch([{ op: 'skeleton', panels: [{ id: 'a', height: 300, title: 'Rates' }, { id: 'b', height: 300 }, { id: 'c', height: 120 }] }])")
            await frame(pg)
            box = pg.locator(".dv-stream")
            assert await box.get_attribute("aria-busy") == "true"
            assert await box.locator(".dv-skeleton").count() == 3
            top = await pg.evaluate("() => document.getElementById('below').getBoundingClientRect().top")
            for pid, t in (("a", "Rates"), ("b", "Credit")):
                await pg.evaluate("() => window.__harness.handle.patch([{ op: 'panel-add', panel: %s }])" % panel(pid, t))
                await frame(pg)
                assert await pg.evaluate("() => document.getElementById('below').getBoundingClientRect().top") == top, pid          # nothing below moved
            assert await box.locator(".dv-skeleton").count() == 1
            order = await box.locator("section.dv-panel").evaluate_all("els => els.map((e) => e.dataset.panel)")
            assert order == ["a", "b", "c"]
            el = await pg.evaluate_handle("() => document.querySelector('[data-panel=a]')")
            await pg.evaluate("() => window.__harness.handle.patch([{ op: 'panel-replace', panel: %s }])" % panel("a", "Rates again"))
            await frame(pg)
            assert await pg.evaluate("(e) => e === document.querySelector('[data-panel=a]')", el)
            assert "Rates again" in await pg.locator("[data-panel=a] .dv-panel-title").text_content()
            await pg.evaluate("() => window.__harness.handle.patch([{ op: 'error', place: 'c', message: '<b>no data</b>' }, { op: 'done' }])")
            await frame(pg)
            assert await pg.locator(".dv-stream-error").text_content() == "<b>no data</b>"
            assert await pg.locator(".dv-stream-error").get_attribute("role") == "alert"
            assert await pg.locator(".dv-stream").get_attribute("aria-busy") is None
            assert await pg.locator(".dv-skeleton").count() == 0
            assert pg.errors == [], pg.errors
            assert await pg.evaluate("window.__csp") == []
    browsers.run(go(), timeout=120)
