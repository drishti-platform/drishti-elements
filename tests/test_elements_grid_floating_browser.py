# Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>. All rights reserved.
# Drishti Elements. Proprietary: see the LICENSE file at the root of this repository.
"""The floating filter row (grid parity E24) in a real browser: typing filters, the mark shows, the clear button clears."""
import pytest

from test_elements_grid_browser import opened, route, settle

pytestmark = pytest.mark.spread

MOUNT = """() => {
  const el = document.createElement('drishti-grid'); el.id = 'fl'; el.style.height = '320px'; el.style.width = '900px'; document.body.prepend(el);
  el.options = { layout: 'wells', density: 'compact', floatingFilters: true, getRowId: (r) => r.ID, columns: [{ field: 'ID' }, { field: 'QTY', type: 'number' }, { field: 'DESK' }],
    rows: Array.from({ length: 12 }, (_, i) => ({ ID: 'R' + i, QTY: i, DESK: i % 2 ? 'FX' : 'RATES' })) };
  return true;
}"""
M = "document.getElementById('fl').grid.model"


def test_typing_in_the_floating_row_filters_and_marks_and_clear_all_clears(browsers):
    async def go():
        async with browsers.page(1200, 800, route=route) as pg:
            await opened(pg)
            await pg.evaluate(MOUNT)
            await pg.wait_for_function("() => document.querySelectorAll('#fl .dg-finput').length === 3")
            await settle(pg)
            q = pg.locator("#fl .dg-finput[data-col='QTY']")
            await q.click()
            await pg.keyboard.type(">=8")
            await pg.wait_for_function("() => (%s).rowCount() === 4" % M)
            assert await pg.evaluate("() => document.activeElement.dataset.col") == "QTY"      # the caret stayed through the repaint
            assert await pg.locator("#fl .dg-hfiltered").count() == 1
            await pg.locator("#fl .dg-finput[data-col='DESK']").click()
            await pg.keyboard.type("fx")
            await pg.wait_for_function("() => (%s).rowCount() === 2" % M)
            await pg.locator("#fl .dg-fclear").click()
            await pg.wait_for_function("() => (%s).rowCount() === 12" % M)
            await pg.wait_for_function("() => document.querySelectorAll('#fl .dg-hfiltered').length === 0")      # the heading marks repaint after the rows: wait on them
            assert await pg.locator("#fl .dg-hfiltered").count() == 0
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=120)
