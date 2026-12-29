# Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>. All rights reserved.
# Drishti Elements. Proprietary: see the LICENSE file at the root of this repository.
"""Clipboard II (grid parity E14) in a real browser: a spreadsheet's HTML table pasted lands typed, a 2 by 2 block repeats over a 4 by 4 range,
Ctrl+X copies and empties the editable cells as one undo step, and a masked cell is copied as its words, never its value."""
import pytest

from test_elements_grid_browser import opened, route, settle

pytestmark = pytest.mark.spread

MOUNT = """() => {
  const C = window.Drishti.elements.values;
  C.registerMaskReasons({ entitlement: 'no entitlement to this desk' });
  const el = document.createElement('drishti-grid'); el.id = 'clip-grid'; el.style.height = '320px'; el.style.width = '900px'; document.body.prepend(el);
  el.options = { layout: 'wells', density: 'compact', getRowId: (r) => r.ID, columns: [{ field: 'ID' }, { field: 'DESK', editable: true }, { field: 'QTY', type: 'number', editable: true },
    { field: 'DAY', type: 'date', editable: true }, { field: 'MTM', type: 'number' }, { field: 'SECRET', type: 'number', restricted: 'entitlement' }],
    rows: Array.from({ length: 6 }, (_, i) => ({ ID: 'R' + i, DESK: 'D' + i, QTY: i + 1, DAY: '2026-11-0' + (i + 1), MTM: i * 10, SECRET: 99 })) };
  return true;
}"""
PASTE = """(html) => { const g = document.getElementById('clip-grid').grid, dt = new DataTransfer(); dt.setData('text/html', html); dt.setData('text/plain', 'ignored');
  const e = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(e, 'clipboardData', { value: dt });          // Firefox's constructor takes no clipboardData
  g.body.scroller.dispatchEvent(e); return e.defaultPrevented; }"""
VAL = "(rc) => { const m = document.getElementById('clip-grid').grid.model; return m.cellValue(rc[0], rc[1]); }"


def test_html_paste_repeat_paste_cut_and_a_masked_copy(browsers):
    async def go():
        async with browsers.page(1200, 800, route=route) as pg:
            await opened(pg)
            await pg.evaluate(MOUNT)
            await pg.wait_for_function("() => document.querySelectorAll('#clip-grid .dg-cell').length > 10")
            await settle(pg)
            model = "document.getElementById('clip-grid').grid.model"
            await pg.evaluate("() => { const m = %s; m.navigator.setFocus(0, 1); m.selection.startRange(0, 1); }" % model)
            prevented = await pg.evaluate(PASTE, "<table><tr><td>Rates</td><td>1,250.5</td><td>6 Nov 2026</td></tr><tr><td>FX</td><td>(300)</td><td>07/11/2026</td></tr></table>")
            assert prevented
            await pg.wait_for_function("(v) => (%s).cellValue(1, 2) === -300" % model)
            assert await pg.evaluate(VAL, [0, 2]) == 1250.5
            assert await pg.evaluate(VAL, [0, 3]) == "2026-11-06"
            assert await pg.evaluate(VAL, [1, 1]) == "FX"
            # one undo restores the whole paste
            await pg.evaluate("() => document.getElementById('clip-grid').grid.undo()")
            await pg.wait_for_function("() => (%s).cellValue(0, 2) === 1" % model)
            # a 2 by 2 block into a 4 by 2 range repeats
            await pg.evaluate("() => { const m = %s; m.selection.startRange(0, 1); m.selection.extendRange(3, 2); }" % model)
            await pg.evaluate(PASTE, "<table><tr><td>p</td><td>10</td></tr><tr><td>q</td><td>20</td></tr></table>")
            await pg.wait_for_function("() => (%s).cellValue(3, 2) === 20" % model)
            assert [await pg.evaluate(VAL, [r, 1]) for r in range(4)] == ["p", "q", "p", "q"]
            # Ctrl+X: copied, the editable cells emptied, one undo step; the read-only MTM kept
            await pg.evaluate("() => { const m = %s; m.selection.startRange(0, 1); m.selection.extendRange(1, 4); }" % model)
            await pg.locator("#clip-grid .dg-scroll").focus()
            await pg.keyboard.press("Control+x")
            await pg.wait_for_function("() => (%s).cellValue(0, 1) === null" % model)
            assert await pg.evaluate(VAL, [1, 4]) == 10
            assert await pg.evaluate("() => document.getElementById('clip-grid').grid.lastCopy.split('\\n').length") == 2
            await pg.evaluate("() => document.getElementById('clip-grid').grid.undo()")
            await pg.wait_for_function("() => (%s).cellValue(0, 1) === 'p'" % model)
            # a masked cell is copied as its words
            await pg.evaluate("() => { const m = %s; m.selection.startRange(0, 4); m.selection.extendRange(0, 5); }" % model)
            await pg.keyboard.press("Control+c")
            text = await pg.evaluate("() => document.getElementById('clip-grid').grid.lastCopy")
            assert "99" not in text and "Restricted" in text, text
            html = await pg.evaluate("() => document.getElementById('clip-grid').grid.lastCopyHtml")
            assert html.startswith("<table>") and "99" not in html
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=120)
