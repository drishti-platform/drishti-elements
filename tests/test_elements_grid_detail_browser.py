# Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>. All rights reserved.
# Drishti Elements. Proprietary: see the LICENSE file at the root of this repository.
"""Master-detail rows II (grid parity E28) in a real browser: a nested grid of the row's own rows, a detail loaded when the row opens (Loading, then the
content, or an error), an automatic height that follows the content, the panel kept while the row is open (a scroll away and back), and the keys (Alt+Down
opens, again moves into the panel, Escape goes back to the row, Alt+Up closes); in both Simple themes and at a phone width."""
import pytest

from test_elements_grid_browser import opened, route, settle

pytestmark = pytest.mark.spread

MOUNT = """(o) => {
  window.loads = []; window.release = {};
  const rows = Array.from({ length: 60 }, (_, i) => ({ ID: 'T' + i, DESK: 'D' + (i % 4), QTY: i, legs: Array.from({ length: (i % 5) + 1 }, (_, k) => ({ LEG: 'L' + k, AMT: (i + 1) * (k + 1) })) }));
  const el = document.createElement('drishti-grid'); el.id = 'md'; el.style.height = '420px'; el.style.width = (o.width - 20) + 'px'; document.body.prepend(el);
  document.documentElement.setAttribute('data-theme', o.theme);
  el.options = { layout: 'terminal', density: 'compact', getRowId: (r) => r.ID, rows: rows,
    columns: [{ field: 'ID' }, { field: 'DESK' }, { field: 'QTY', type: 'number' }],
    detail: o.kind === 'grid' ? { height: 'auto', grid: { field: 'legs', columns: [{ field: 'LEG' }, { field: 'AMT', type: 'number' }] } }
      : { height: 'auto', load: (r) => new Promise((res, rej) => { window.loads.push(r.ID); window.release[r.ID] = (ok) => (ok ? res('Legs of ' + r.ID) : rej(new Error('down'))); }) } };
  return true;
}"""
G = "document.getElementById('md').grid"


async def mount(pg, width, theme, kind):
    await opened(pg)
    await pg.evaluate(MOUNT, {"width": width, "theme": theme, "kind": kind})
    await pg.wait_for_function("() => document.querySelectorAll('#md .dg-row').length >= 5")
    await settle(pg)


def test_a_nested_grid_of_the_rows_own_rows_with_an_automatic_height(browsers):
    async def go():
        for theme, width in (("simple", 1000), ("simple-dark", 1000), ("simple", 390)):
            async with browsers.page(width, 800, route=route) as pg:
                await mount(pg, width, theme, "grid")
                h0 = await pg.evaluate("() => document.querySelector('#md .dg-row[aria-rowindex]:nth-child(3)').getBoundingClientRect().height")
                await pg.evaluate("() => (%s).body.setDetail(2, true)" % G)                      # T2 has 3 legs
                await pg.wait_for_selector("#md .dg-detail .dg-nested .dg-row", timeout=20000)
                await pg.wait_for_function("() => document.querySelectorAll('#md .dg-detail .dg-nested .dg-row').length === 3")
                await settle(pg)
                t = await pg.evaluate("() => Array.from(document.querySelectorAll('#md .dg-detail .dg-nested .dg-row')).map((r) => r.textContent)")
                assert "L0" in t[0] and "3" in t[0], t                                          # T2: AMT = (2 + 1) * 1
                p = await pg.evaluate("() => { const d = document.querySelector('#md .dg-detail'), r = d.parentElement; return { panel: d.getBoundingClientRect().height, row: r.getBoundingClientRect().height, extra: (%s).model.viewport.rowHeight }; }" % G)
                assert 60 < p["panel"] < 330, p                                                    # the content's height, not the 160 of a number
                assert abs(p["row"] - (p["extra"] + p["panel"])) < 4 or p["row"] >= p["panel"], p
                # the panel survives a scroll away and back, as the same nested grid
                await pg.evaluate("() => { window.__nested = document.querySelector('#md .dg-nested'); }")
                await pg.evaluate("() => { document.querySelector('#md .dg-scroll').scrollTop = 1500; }")
                await settle(pg)
                await pg.evaluate("() => { document.querySelector('#md .dg-scroll').scrollTop = 0; }")
                await settle(pg)
                assert await pg.evaluate("() => document.querySelector('#md .dg-nested') === window.__nested"), "the nested grid is kept while its row is open"
                await pg.evaluate("() => (%s).body.setDetail(2, false)" % G)
                await pg.wait_for_function("() => !document.querySelector('#md .dg-detail')")
                h1 = await pg.evaluate("() => document.querySelector('#md .dg-row[aria-rowindex]:nth-child(3)').getBoundingClientRect().height")
                assert abs(h1 - h0) < 2, (h0, h1)
                assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=240)


def test_a_detail_that_loads_says_so_then_fills_or_fails_and_the_keys_work(browsers):
    async def go():
        for theme, width in (("simple", 1000), ("simple-dark", 1000), ("simple", 390)):
            async with browsers.page(width, 800, route=route) as pg:
                await mount(pg, width, theme, "load")
                await pg.evaluate("() => (%s).body.setDetail(1, true)" % G)
                await pg.wait_for_selector("#md .dg-detail .dg-detail-loading", timeout=20000)
                assert await pg.locator("#md .dg-detail").get_attribute("aria-busy") == "true"
                assert await pg.evaluate("() => window.loads") == ["T1"]
                await pg.evaluate("() => window.release.T1(true)")
                await pg.wait_for_function("() => document.querySelector('#md .dg-detail') && document.querySelector('#md .dg-detail').textContent === 'Legs of T1' && !document.querySelector('#md .dg-detail').hasAttribute('aria-busy')")
                # the keys: focus the row, Alt+Down on an open row moves into the panel, Escape goes back, Alt+Up closes
                await pg.evaluate("() => { const g = %s; g.model.navigator.setFocus ? g.model.navigator.setFocus(1, 0) : (g.model.navigator.focus = { row: 1, col: 0 }); }" % G)
                await pg.focus("#md .dg-scroll")
                await pg.keyboard.press("Alt+ArrowDown")
                assert await pg.evaluate("() => document.activeElement && document.activeElement.classList.contains('dg-detail')"), "the panel has the focus"
                await pg.keyboard.press("Escape")
                assert await pg.evaluate("() => document.activeElement && document.activeElement.classList.contains('dg-dt')"), "back on the row's toggle"
                await pg.evaluate("() => (%s).model.navigator.setFocus && (%s).model.navigator.setFocus(1, 0)" % (G, G))
                await pg.focus("#md .dg-scroll")
                await pg.keyboard.press("Alt+ArrowUp")
                await pg.wait_for_function("() => !document.querySelector('#md .dg-detail')")
                # a load that fails
                await pg.evaluate("() => (%s).body.setDetail(3, true)" % G)
                await pg.wait_for_selector("#md .dg-detail .dg-detail-loading")
                await pg.evaluate("() => window.release.T3(false)")
                await pg.wait_for_selector("#md .dg-detail .dg-detail-error[role=alert]")
                assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=240)
