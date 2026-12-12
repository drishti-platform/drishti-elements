# Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>. All rights reserved.
# Drishti Elements. Proprietary: see the LICENSE file at the root of this repository.
"""The fill handle (grid parity E13) in a real browser: the handle appears at the corner of the selected range, dragging it down continues a series
(1, 2 gives 3, 4, 5), one undo restores it, Ctrl+D copies the first row through the range, and a grid without the option has no handle."""
import pytest

from test_elements_grid_browser import opened, route, settle

pytestmark = pytest.mark.spread

MOUNT = """() => {
  const mk = (id, opts) => { const el = document.createElement('drishti-grid'); el.id = id; el.style.height = '320px'; el.style.width = '900px'; document.body.prepend(el); el.options = opts; return el; };
  const cols = [{ field: 'ID' }, { field: 'QTY', type: 'number', editable: true }, { field: 'DESK', editable: true }];
  const rows = () => Array.from({ length: 8 }, (_, i) => ({ ID: 'R' + i, QTY: i < 2 ? i + 1 : 0, DESK: 'D' + i }));
  mk('fill-grid', { layout: 'wells', density: 'compact', getRowId: (r) => r.ID, columns: cols, rows: rows(), fillHandle: true });
  mk('plain-grid', { layout: 'wells', density: 'compact', getRowId: (r) => r.ID, columns: cols, rows: rows() });
  return true;
}"""
M = "document.getElementById('fill-grid').grid.model"


def test_the_handle_drags_a_series_one_undo_and_ctrl_d_copies(browsers):
    async def go():
        async with browsers.page(1200, 800, route=route) as pg:
            await opened(pg)
            await pg.evaluate(MOUNT)
            await pg.wait_for_function("() => document.querySelectorAll('#fill-grid .dg-cell').length > 10")
            await settle(pg)
            await pg.evaluate("() => { const m = %s; m.navigator.setFocus(0, 1); m.selection.startRange(0, 1); m.selection.extendRange(1, 1); }" % M)
            await pg.wait_for_function("() => { const h = document.querySelector('#fill-grid .dg-fill-handle'); return h && h.style.display === 'block'; }")
            assert await pg.locator("#plain-grid .dg-fill-handle").count() == 0
            hb = await pg.locator("#fill-grid .dg-fill-handle").bounding_box()
            target = await pg.locator("#fill-grid .dg-cell[data-r='4'][data-c='1']").bounding_box()
            await pg.mouse.move(hb["x"] + hb["width"] / 2, hb["y"] + hb["height"] / 2)
            await pg.mouse.down()
            await pg.mouse.move(target["x"] + 10, target["y"] + target["height"] / 2, steps=6)
            await pg.mouse.up()
            await pg.wait_for_function("() => (%s).cellValue(4, 1) === 5" % M)
            assert [await pg.evaluate("() => (%s).cellValue(%d, 1)" % (M, r)) for r in range(6)] == [1, 2, 3, 4, 5, 0]
            await pg.evaluate("() => document.getElementById('fill-grid').grid.undo()")
            await pg.wait_for_function("() => (%s).cellValue(4, 1) === 0" % M)
            assert await pg.evaluate("() => (%s).cellValue(2, 1)" % M) == 0
            # Ctrl+D: the first row of the range through the rest of it
            await pg.evaluate("() => { const m = %s; m.selection.startRange(0, 2); m.selection.extendRange(3, 2); }" % M)
            await pg.locator("#fill-grid .dg-scroll").focus()
            await pg.keyboard.press("Control+d")
            await pg.wait_for_function("() => (%s).cellValue(3, 2) === 'D0'" % M)
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=120)
