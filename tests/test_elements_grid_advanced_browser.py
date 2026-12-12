# Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>. All rights reserved.
# Drishti Elements. Proprietary: see the LICENSE file at the root of this repository.
"""Advanced filter and find in the grid (grid parity E25) in a real browser."""
import pytest
import pytest

from test_elements_grid_browser import opened, route, settle

pytestmark = pytest.mark.spread

MOUNT = """() => {
  const el = document.createElement('drishti-grid'); el.id = 'ad'; el.style.height = '360px'; el.style.width = '900px'; document.body.prepend(el);
  el.options = { layout: 'wells', density: 'compact', advancedFilter: true, findInGrid: true, getRowId: (r) => r.ID,
    columns: [{ field: 'ID' }, { field: 'QTY', header: 'Qty', type: 'number' }, { field: 'DESK', header: 'Desk' }],
    rows: Array.from({ length: 40 }, (_, i) => ({ ID: 'R' + i, QTY: i, DESK: i % 3 === 0 ? 'FX' : i % 3 === 1 ? 'RATES' : 'CREDIT' })) };
  return true;
}"""
M = "document.getElementById('ad').grid.model"


def test_advanced_filter_text_and_builder_stay_one_condition(browsers):
    async def go():
        async with browsers.page(1200, 800, route=route) as pg:
            await opened(pg)
            await pg.evaluate(MOUNT)
            await pg.wait_for_function("() => document.querySelectorAll('#ad .dg-cell').length > 6")
            await settle(pg)
            await pg.locator("#ad [data-act='advanced-filter']").click()
            await pg.wait_for_selector("dialog.dg-adv[open]")
            await pg.locator(".dg-adv-text").fill("Desk = FX AND (Qty > 30 OR Qty < 4)")
            assert await pg.locator(".dg-adv-leaf").count() == 3                               # the text became rows
            await pg.locator(".dg-adv-apply").click()
            await pg.wait_for_selector("dialog.dg-adv", state="detached")
            await pg.wait_for_function("() => (%s).rowCount() === 5" % M)                    # 0 3 (FX under 4), 33 36 39 (FX over 30)
            await pg.locator("#ad [data-act='advanced-filter']").click()
            await pg.wait_for_selector("dialog.dg-adv[open]")
            await pg.locator(".dg-adv-text").fill("Qty >")
            assert (await pg.text_content(".dg-adv-error")) != ""
            await pg.locator(".dg-adv-clear").click()
            await pg.wait_for_function("() => (%s).rowCount() === 40" % M)
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=120)


def test_find_marks_the_matches_and_walks_them(browsers):
    async def go():
        async with browsers.page(1200, 800, route=route) as pg:
            await opened(pg)
            await pg.evaluate(MOUNT)
            await pg.wait_for_function("() => document.querySelectorAll('#ad .dg-cell').length > 6")
            await settle(pg)
            await pg.locator("#ad .dg-scroll").focus()
            await pg.keyboard.press("Control+f")
            await pg.wait_for_selector("#ad .dg-find:not([hidden]) .dg-find-in")
            await pg.keyboard.type("credit")
            await pg.wait_for_function("() => document.querySelector('#ad .dg-find-count').textContent === '1 of 13'")
            await pg.wait_for_selector("#ad .dg-found-now")
            await pg.keyboard.press("Enter")
            await pg.wait_for_function("() => document.querySelector('#ad .dg-find-count').textContent === '2 of 13'")
            assert await pg.evaluate("() => (%s).navigator.focus.row" % M) == 5
            await pg.keyboard.press("Escape")
            await pg.wait_for_function("() => document.querySelectorAll('#ad .dg-found-now, #ad .dg-found').length === 0")
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=120)
