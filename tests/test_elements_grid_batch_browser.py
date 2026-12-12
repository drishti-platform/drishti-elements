# Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>. All rights reserved.
# Drishti Elements. Proprietary: see the LICENSE file at the root of this repository.
"""Batch editing (grid parity E27) in a real browser: a typed change is marked dirty and unsaved, Save sends it, Discard takes it back."""
import pytest

from test_elements_grid_browser import opened, route, settle

pytestmark = pytest.mark.spread

MOUNT = """() => {
  window.sent = [];
  const el = document.createElement('drishti-grid'); el.id = 'bt'; el.style.height = '320px'; el.style.width = '900px'; document.body.prepend(el);
  el.options = { layout: 'wells', density: 'compact', getRowId: (r) => r.ID,
    editing: { batch: true, writeBack: async (tx) => { window.sent.push(tx.edits.length); return { status: 'applied' }; } },
    columns: [{ field: 'ID' }, { field: 'QTY', type: 'number', editable: true, min: 0 }, { field: 'DESK', editable: true }],
    rows: Array.from({ length: 6 }, (_, i) => ({ ID: 'R' + i, QTY: i, DESK: 'FX' })) };
  return true;
}"""
M = "document.getElementById('bt').grid.model"


def test_a_change_is_dirty_until_saved_and_discard_takes_it_back(browsers):
    async def go():
        async with browsers.page(1200, 800, route=route) as pg:
            await opened(pg)
            await pg.evaluate(MOUNT)
            await pg.wait_for_function("() => document.querySelectorAll('#bt .dg-row').length >= 6")
            await settle(pg)
            assert await pg.locator("#bt .dg-batch").is_hidden()
            await pg.evaluate("() => (%s).editing.commit([{ r: 1, c: 1, value: 40 }, { r: 2, c: 2, value: 'IR' }])" % M)
            await pg.wait_for_function("() => document.querySelectorAll('#bt .dg-cell.dg-dirty').length === 2")
            assert "2 unsaved changes in 2 rows" in await pg.locator("#bt .dg-batch-words").inner_text()
            assert await pg.evaluate("() => window.sent.length") == 0
            await pg.locator("#bt .dg-batch-save").click()
            await pg.wait_for_function("() => window.sent.length === 1 && window.sent[0] === 2")
            await pg.wait_for_function("() => document.querySelectorAll('#bt .dg-cell.dg-dirty').length === 0")
            assert await pg.locator("#bt .dg-batch").is_hidden()
            await pg.evaluate("() => (%s).editing.commit([{ r: 3, c: 1, value: 77 }])" % M)
            await pg.wait_for_function("() => document.querySelectorAll('#bt .dg-cell.dg-dirty').length === 1")
            await pg.locator("#bt .dg-batch-discard").click()
            await pg.wait_for_function("() => (%s).rowAt(3).row.QTY === 3" % M)
            assert await pg.locator("#bt .dg-batch").is_hidden()
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=120)
