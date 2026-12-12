# Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>. All rights reserved.
# Drishti Elements. Proprietary: see the LICENSE file at the root of this repository.
"""The set filter panel (grid parity E23) in a real browser: 100,000 members windowed, search, select all results, the filter set."""
import pytest
import pytest

from test_elements_grid_browser import opened, route, settle

pytestmark = pytest.mark.spread

MOUNT = """() => {
  const el = document.createElement('drishti-grid'); el.id = 'sf'; el.style.height = '320px'; el.style.width = '900px'; document.body.prepend(el);
  el.options = { layout: 'wells', density: 'compact', getRowId: (r) => r.ID, columns: [{ field: 'ID' }, { field: 'QTY', type: 'number' }],
    rows: Array.from({ length: 100000 }, (_, i) => ({ ID: 'M' + String(i).padStart(6, '0'), QTY: i % 7 })) };
  return true;
}"""
M = "document.getElementById('sf').grid.model"


def test_a_hundred_thousand_members_are_windowed_searched_and_filtered(browsers):
    async def go():
        async with browsers.page(1200, 800, route=route) as pg:
            await opened(pg)
            await pg.evaluate(MOUNT)
            await pg.wait_for_function("() => document.querySelectorAll('#sf .dg-cell').length > 4")
            await settle(pg)
            await pg.locator("#sf .dg-hmenu[data-c='0']").click(force=True)
            await pg.locator(".dg-menu [data-action='member-filter']").click()
            await pg.wait_for_selector(".dg-sf .dg-sf-row")
            assert await pg.locator(".dg-sf .dg-sf-row").count() < 30                      # a window of the list, not 100,000 rows
            assert "100000 of 100000" in await pg.text_content(".dg-sf-note")
            await pg.locator(".dg-sf-search").fill("M00001")
            await pg.wait_for_function("() => document.querySelector('.dg-sf-note').textContent.includes('10 shown') || document.querySelector('.dg-sf-note').textContent.includes('shown')")
            await pg.locator(".dg-sf-allrow").click()                                       # (Select all results) twice: none of them, then all of them
            await pg.wait_for_function("() => (%s).rowCount() === 99990" % M)
            await pg.locator(".dg-sf-allrow").click()
            await pg.wait_for_function("() => (%s).rowCount() === 100000" % M)
            await pg.locator(".dg-sf-search").fill("")
            await pg.locator(".dg-sf-row >> nth=1").click()
            await pg.wait_for_function("() => (%s).rowCount() === 99999" % M)
            f = await pg.evaluate("() => (%s).filterModel.ID" % M)
            assert f["type"] == "set" and f["excluded"] == ["M000001"], f
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=120)
