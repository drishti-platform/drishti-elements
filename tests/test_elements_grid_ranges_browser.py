# Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>. All rights reserved.
# Drishti Elements. Proprietary: see the LICENSE file at the root of this repository.
"""Ranges II (grid parity E12) in a real browser: Ctrl+Shift+Down stretches the range to the end of the data, Ctrl+Space selects the column."""
import pytest

from test_elements_grid_browser import opened, route, settle

pytestmark = pytest.mark.spread

MOUNT = """() => {
  const el = document.createElement('drishti-grid'); el.id = 'rg'; el.style.height = '320px'; el.style.width = '900px'; document.body.prepend(el);
  el.options = { layout: 'wells', density: 'compact', getRowId: (r) => r.ID, columns: [{ field: 'ID' }, { field: 'QTY', type: 'number' }, { field: 'DESK' }],
    rows: Array.from({ length: 8 }, (_, i) => ({ ID: 'R' + i, QTY: i === 3 ? null : i, DESK: 'D' + i })) };
  return true;
}"""
M = "document.getElementById('rg').grid.model"


def test_ctrl_shift_arrow_stretches_to_the_edge_and_ctrl_space_takes_the_column(browsers):
    async def go():
        async with browsers.page(1200, 800, route=route) as pg:
            await opened(pg)
            await pg.evaluate(MOUNT)
            await pg.wait_for_function("() => document.querySelectorAll('#rg .dg-cell').length > 10")
            await settle(pg)
            await pg.evaluate("() => { const m = %s; m.navigator.setFocus(0, 1); m.selection.startRange(0, 1); }" % M)
            await pg.locator("#rg .dg-scroll").focus()
            await pg.keyboard.press("Control+Shift+ArrowDown")
            await pg.wait_for_function("() => (%s).getRanges()[0].r2 === 2" % M)
            await pg.keyboard.press("Control+Shift+ArrowDown")
            await pg.wait_for_function("() => (%s).getRanges()[0].r2 === 4" % M)
            await pg.keyboard.press("Control+Space")
            await pg.wait_for_function("() => { const r = (%s).getRanges(); return r.length === 1 && r[0].r1 === 0 && r[0].r2 === 7 && r[0].c1 === r[0].c2; }" % M)
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=120)


def test_row_numbers_select_rows_and_the_range_handle_stretches_the_range(browsers):
    async def go():
        async with browsers.page(1200, 800, route=route) as pg:
            await opened(pg)
            await pg.evaluate(MOUNT.replace("layout: 'wells',", "layout: 'wells', rowNumbers: true, rangeHandle: true,").replace("'rg'", "'rn'"))
            await pg.wait_for_function("() => document.querySelectorAll('#rn .dg-rownum').length > 4")
            await settle(pg)
            mm = "document.getElementById('rn').grid.model"
            await pg.locator("#rn .dg-rownum >> nth=2").click()
            await pg.wait_for_function("() => { const r = (%s).getRanges(); return r.length === 1 && r[0].r1 === 2 && r[0].r2 === 2 && r[0].c1 === 1 && r[0].c2 === 3; }" % mm)
            await pg.locator("#rn .dg-rownum >> nth=1").click(modifiers=["Shift"])
            await pg.wait_for_function("() => { const r = (%s).getRanges()[0]; return r.r2 === 1 || r.r1 === 1; }" % mm)
            await pg.evaluate("() => (%s).selectRange(0, 1, 0, 1, {})" % mm)
            await pg.wait_for_selector("#rn .dg-range-handle", state="visible")
            h = await pg.locator("#rn .dg-range-handle").bounding_box()
            t = await pg.locator("#rn .dg-cell[data-r='3'][data-c='3']").bounding_box()
            await pg.mouse.move(h["x"] + 4, h["y"] + 4)
            await pg.mouse.down()
            await pg.mouse.move(t["x"] + 10, t["y"] + 6, steps=6)
            await pg.mouse.up()
            await pg.wait_for_function("() => { const r = (%s).getRanges()[0]; return r.r2 === 3 && r.c2 === 3; }" % mm)
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=120)
