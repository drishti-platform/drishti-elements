# Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>. All rights reserved.
# Drishti Elements. Proprietary: see the LICENSE file at the root of this repository.
"""Row layout (grid parity E34) in a real browser: height by rule, a full-width row, a cell over following columns."""
import pytest

from test_elements_grid_browser import opened, route, settle

pytestmark = pytest.mark.spread

MOUNT = """() => {
  const el = document.createElement('drishti-grid'); el.id = 'rl'; el.style.height = '360px'; el.style.width = '900px'; document.body.prepend(el);
  el.options = { layout: 'wells', density: 'compact', getRowId: (r) => r.ID,
    rowHeightRules: [{ when: { field: 'KIND', op: 'eq', value: 'big' }, height: 64 }],
    fullWidthRow: { when: { field: 'KIND', op: 'eq', value: 'note' }, text: 'DESK' },
    columns: [{ field: 'ID' }, { field: 'DESK', colSpan: { when: { field: 'KIND', op: 'eq', value: 'span' }, span: 2 } }, { field: 'QTY', type: 'number' }],
    rows: [{ ID: 'R0', DESK: 'FX', QTY: 1, KIND: 'a' }, { ID: 'R1', DESK: 'Rates', QTY: 2, KIND: 'big' }, { ID: 'R2', DESK: 'Closed for the day', QTY: 3, KIND: 'note' },
      { ID: 'R3', DESK: 'Wide', QTY: 4, KIND: 'span' }, { ID: 'R4', DESK: 'Credit', QTY: 5, KIND: 'a' }] };
  return true;
}"""


def test_rules_give_heights_full_width_rows_and_spanning_cells(browsers):
    async def go():
        async with browsers.page(1200, 800, route=route) as pg:
            await opened(pg)
            await pg.evaluate(MOUNT)
            await pg.wait_for_function("() => document.querySelectorAll('#rl .dg-row').length >= 5")
            await settle(pg)
            h = await pg.evaluate("() => Array.from(document.querySelectorAll('#rl .dg-row')).map((r) => r.offsetHeight)")
            assert h[1] == 64 and h[0] < 40 and h[4] == h[0], h
            assert await pg.locator("#rl .dg-fullwidth").count() == 1
            assert await pg.locator("#rl .dg-fullwidth").inner_text() == "Closed for the day"
            assert await pg.locator("#rl .dg-fullwidth-row .dg-cell").count() == 1
            w = await pg.evaluate("() => { const r = document.querySelectorAll('#rl .dg-row')[3]; return [r.querySelectorAll('.dg-cell').length, r.querySelector('.dg-spans').offsetWidth]; }")
            assert w[0] == 2 and w[1] >= 200, w
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=120)
