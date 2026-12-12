# Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>. All rights reserved.
# Drishti Elements. Proprietary: see the LICENSE file at the root of this repository.
"""Column groups that open and close and headings that wrap (grid parity E19) in a real browser."""
import pytest

from test_elements_grid_browser import opened, route, settle

pytestmark = pytest.mark.spread

MOUNT = """() => {
  const el = document.createElement('drishti-grid'); el.id = 'cg'; el.style.height = '320px'; el.style.width = '900px'; document.body.prepend(el);
  el.options = { layout: 'wells', density: 'compact', headingLines: 2, getRowId: (r) => r.ID, columns: [{ field: 'ID' },
    { field: 'QTY', header: 'Quantity in the book today', type: 'number', group: 'Size', columnGroupShow: 'closed' },
    { field: 'LOW', type: 'number', group: 'Size', columnGroupShow: 'open' }, { field: 'HIGH', type: 'number', group: 'Size', columnGroupShow: 'open' }],
    rows: Array.from({ length: 5 }, (_, i) => ({ ID: 'R' + i, QTY: i, LOW: i - 1, HIGH: i + 1 })) };
  return true;
}"""
LEAFS = "() => Array.from(document.querySelectorAll('#cg .dg-hleaf .dg-hlabel')).map((e) => e.textContent).join(',')"


def test_the_group_heading_opens_and_closes_its_columns_and_headings_wrap(browsers):
    async def go():
        async with browsers.page(1200, 800, route=route) as pg:
            await opened(pg)
            await pg.evaluate(MOUNT)
            await pg.wait_for_function("() => document.querySelectorAll('#cg .dg-ctoggle').length === 1")
            await settle(pg)
            assert await pg.evaluate(LEAFS) == "ID,LOW,HIGH"
            assert await pg.evaluate("() => document.querySelector('#cg .dg-hleaf').offsetHeight") > 30       # two lines tall
            await pg.locator("#cg .dg-ctoggle").click()
            await pg.wait_for_function("() => (%s) === 'ID,Quantity in the book today'" % LEAFS[6:])
            assert await pg.locator("#cg .dg-ctoggle").get_attribute("aria-expanded") == "false"
            await pg.locator("#cg .dg-ctoggle").click()
            await pg.wait_for_function("() => (%s) === 'ID,LOW,HIGH'" % LEAFS[6:])
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=120)
