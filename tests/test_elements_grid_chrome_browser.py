#
# Drishti Elements
#
# Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>.
# All rights reserved.
#
# PROPRIETARY.
#
# This file is the proprietary property of Ashutosh Sinha.
# Copying, use, modification or distribution of this file, via any medium,
# is not permitted except with the express prior written permission of the
# copyright holder.
#
"""The side panel, status items, host menu items with submenus, overlays, tooltips and cell notes (grid parity E20, E35) in a real browser, in both Simple
themes and at a phone width:

* the side panel opens Columns (search, show or hide, pin, Size to fit, Autosize all), Filters (clear one) and a host pane whose cleanup runs on close; Escape closes;
* status items (rows, selected, filtered, a host panel), a cell tooltip and a heading tooltip, notes with their mark, tooltip and cell-menu item;
* the host's column and cell menu items, a submenu two deep and Back by the keys;
* an overlay (loading, error, custom) covers the rows and goes away; a phone has the side panel under the grid."""
from pathlib import Path

import pytest

pytestmark = pytest.mark.spread

STATIC = Path(__file__).resolve().parents[1]
ORIGIN = "http://render.test"
PAGE = "/tests/support/drishti_grid-chrome.html"
HEADERS = {"content-security-policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:"}
TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "application/javascript", ".json": "application/json"}
CSP_JS = ("window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));")
READY = "() => window.__harness && window.__harness.ready && document.querySelector('.dg-row')"
SETTLE = "() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30))))"
M = "window.__harness.grid.model"


def router():
    async def route(r):
        path = r.request.url[len(ORIGIN):].split("?")[0].split("#")[0]
        f = STATIC / path[1:] if path.startswith("/") else None
        if f and f.is_file():
            headers = {"content-type": TYPES.get(f.suffix, "application/octet-stream")}
            if f.suffix == ".html":
                headers.update(HEADERS)
            return await r.fulfill(status=200, body=f.read_bytes(), headers=headers)
        return await r.fulfill(status=404, body="")
    return route


async def opened(pg, query=""):
    await pg.add_init_script(CSP_JS)
    await pg.goto(ORIGIN + PAGE + query)
    await pg.wait_for_function(READY, timeout=30000)
    await pg.evaluate(SETTLE)


async def box(pg, sel):
    return await pg.locator(sel).first.bounding_box()


async def drag(pg, src, x, y):
    b = await box(pg, src)
    await pg.mouse.move(b["x"] + 14, b["y"] + b["height"] / 2)               # on the label, not on the menu button
    await pg.mouse.down()
    await pg.mouse.move(x, y, steps=8)
    await pg.mouse.up()
    await pg.evaluate(SETTLE)


async def status(pg):
    return await pg.evaluate("() => (document.querySelector('.dg-toast') || {}).textContent || ''")





def head(label):
    return ".dg-hcell.dg-leaf:has(.dg-hlabel:text-is('%s'))" % label


async def toast(pg):
    return await pg.evaluate("() => (document.querySelector('.dg-toast') || {}).textContent || ''")


def test_the_side_bar_columns_filters_and_a_host_pane_in_both_themes(browsers):
    async def go():
        for theme in ("simple", "simple-dark"):
            async with browsers.page(1000, 600, route=router()) as pg:
                await opened(pg, "?feature=sidebar&theme=" + theme)
                tabs = await pg.evaluate("() => Array.from(document.querySelectorAll('.dg-sb-tab')).map((b) => b.getAttribute('aria-label'))")
                assert tabs == ["Columns", "Filters", "Notes"]
                assert await pg.evaluate("() => document.querySelector('.dg-sb-pane').hidden")
                await pg.click(".dg-sb-tab[data-pane=columns]")
                await pg.wait_for_function("() => document.querySelectorAll('.dg-sb-item').length === 6")
                await pg.click(".dg-sb-item[data-col=BOOK] input[type=checkbox]")                       # hide Book
                await pg.wait_for_function("() => %s.columns.get('BOOK').hidden" % M)
                await pg.click(".dg-sb-item[data-col=QTY] .dg-sb-pin >> nth=1")                          # pin Qty right
                await pg.wait_for_function("() => %s.columns.get('QTY').pinned === 'right'" % M)
                assert await pg.evaluate("() => document.querySelector('.dg-sb-item[data-col=ID] .dg-sb-pin').disabled") is True, 'a locked column cannot be pinned here either'
                await pg.fill(".dg-sb-search", "mtm")
                assert await pg.evaluate("() => document.querySelectorAll('.dg-sb-item').length") == 1
                await pg.fill(".dg-sb-search", "")
                before = await pg.evaluate("() => %s.columns.get('ID').width" % M)
                await pg.click("text=Size to fit")
                widths = await pg.evaluate("() => %s.columns.visible().filter((c) => !c.rowNumber).map((c) => c.width).reduce((a, b) => a + b, 0)" % M)
                room = await pg.evaluate("() => document.querySelector('.dg-scroll').clientWidth")
                assert abs(widths - room) <= 48, (widths, room)                                        # the check column is the rest
                assert await pg.evaluate("() => %s.columns.get('ID').width" % M) != before
                await pg.click("text=Autosize all")
                await pg.click(".dg-sb-tab[data-pane=filters]")
                assert await pg.evaluate("() => document.querySelector('.dg-sb-empty').textContent") == "No filters"
                await pg.evaluate("() => %s.setFilterModel({ DESK: { type: 'text', op: 'equals', value: 'FX' } })" % M)
                await pg.wait_for_function("() => document.querySelector('.dg-sb-item[data-col=DESK]')")
                await pg.click(".dg-sb-x")
                await pg.wait_for_function("() => Object.keys(%s.filterModel).length === 0" % M)
                await pg.click(".dg-sb-tab[data-pane=host]")
                assert await pg.evaluate("() => document.getElementById('host-text').textContent") == "Host pane for 60 trades"
                await pg.keyboard.press("Escape")
                assert await pg.evaluate("() => document.querySelector('.dg-sb-pane').hidden")
                assert await pg.evaluate("() => window.__harness.hostClosed") == 1, "the host pane's cleanup ran"
                assert pg.errors == [], pg.errors
                assert await pg.evaluate("window.__csp") == []
    browsers.run(go(), timeout=180)


def test_the_side_bar_opens_at_the_start_and_a_phone_gets_it_under_the_grid(browsers):
    async def go():
        async with browsers.page(390, 700, route=router()) as pg:
            await opened(pg, "?feature=sidebar&open=columns")
            assert not await pg.evaluate("() => document.querySelector('.dg-sb-pane').hidden")
            box = await pg.evaluate("() => { const a = document.querySelector('.dg-scroll').getBoundingClientRect(), b = document.querySelector('.dg-sidebar').getBoundingClientRect(); return [a.bottom, b.top, b.width]; }")
            assert box[1] >= box[0] - 2 and box[2] <= 392, box
            assert await pg.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1")
            await pg.click(".dg-sb-tab[data-pane=columns]")
            assert await pg.evaluate("() => document.querySelector('.dg-sb-pane').hidden")
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=120)


def test_status_panels_tooltips_notes_and_menu_items_in_both_themes(browsers):
    async def go():
        for theme in ("simple", "simple-dark"):
            async with browsers.page(1000, 600, route=router()) as pg:
                await opened(pg, "?feature=extras&theme=" + theme)
                text = await pg.evaluate("() => Array.from(document.querySelectorAll('.dg-spanel:not([hidden])')).map((e) => e.textContent)")
                assert text == ["60 rows", "Grid 60"], text
                await pg.evaluate("() => %s.selection.selectAll(['Rates-1', 'Rates-2'])" % M)
                await pg.wait_for_function("() => Array.from(document.querySelectorAll('.dg-spanel:not([hidden])')).some((e) => e.textContent === '2 selected')")
                # a cell tooltip: Qty over 150 (Rates-16 has 160)
                await pg.evaluate("() => { document.querySelector('.dg-scroll').scrollTop = 0; }")
                cell = pg.locator(".dg-cell[data-r='15'][data-c='3']")
                await cell.scroll_into_view_if_needed()
                await cell.hover()
                await pg.wait_for_function("() => { const t = document.querySelector('.dg-celltip'); return t && !t.hidden && t.textContent === 'Large: Rates-16'; }")
                await pg.mouse.move(5, 5)
                await pg.wait_for_function("() => document.querySelector('.dg-celltip').hidden")
                await pg.evaluate("() => { document.querySelector('.dg-scroll').scrollTop = 0; }")
                hb = pg.locator(head("MTM"))
                await hb.hover(position={"x": 12, "y": 8})
                await pg.wait_for_function("() => { const t = document.querySelector('.dg-celltip'); return t && !t.hidden && t.textContent === 'Mark to market'; }")
                # a note: the corner mark on Rates-1 Qty, its words in the tooltip, and the cell menu adds one
                await pg.wait_for_function("() => document.querySelectorAll('.dg-has-note').length === 1")
                await pg.locator(".dg-cell[data-r='0'][data-c='3']").hover()
                await pg.wait_for_function("() => { const t = document.querySelector('.dg-celltip'); return t && !t.hidden && t.textContent.indexOf('check this') >= 0; }")
                await pg.locator(".dg-cell[data-r='1'][data-c='3']").click(button="right")
                await pg.click(".dg-menu-item:has-text('Add a note')")
                await pg.fill(".dg-menu-input", "second note")
                await pg.keyboard.press("Enter")
                await pg.wait_for_function("() => document.querySelectorAll('.dg-has-note').length === 2")
                assert (await pg.evaluate("() => window.__harness.grid.getNotes()"))["Rates-2"]["QTY"] == "second note"
                # the host's items, one submenu deep and two
                await pg.locator(".dg-cell[data-r='2'][data-c='1']").click(button="right")
                await pg.click(".dg-menu-item:has-text('Host cell')")
                assert await pg.evaluate("() => window.__harness.said") == "cell Rates-3 DESK"
                # visible and disabled callbacks: Desk only on the Desk column, Not yet drawn and turned off
                await pg.locator(".dg-cell[data-r='2'][data-c='1']").click(button="right")
                labels = await pg.evaluate("() => Array.from(document.querySelectorAll('.dg-menu-item .dg-menu-label')).map((e) => e.textContent)")
                assert "Desk only" in labels and "Not yet" in labels, labels
                assert await pg.evaluate("() => { const b = Array.from(document.querySelectorAll('.dg-menu-item')).find((e) => e.textContent.indexOf('Not yet') >= 0); return b.disabled || b.getAttribute('aria-disabled') === 'true'; }")
                await pg.click(".dg-menu-item:has-text('Desk only')")
                assert await pg.evaluate("() => window.__harness.said") == "desk Rates-3"
                await pg.locator(".dg-cell[data-r='2'][data-c='3']").click(button="right")
                labels = await pg.evaluate("() => Array.from(document.querySelectorAll('.dg-menu-item .dg-menu-label')).map((e) => e.textContent)")
                assert "Desk only" not in labels and "Host cell" in labels, labels
                await pg.keyboard.press("Escape")
                # the host's heading: drawn in the place of the words, the menu button keeps the label, drawn again with the sort
                assert await pg.evaluate("() => { const d = document.querySelector('.dg-hcell.dg-leaf .dg-hlabel.dg-hdrawn [data-host-head]'); return d && d.textContent; }") == "Note ✎"
                assert await pg.locator(".dg-hmenu[aria-label='Column menu: Note']").count() == 1
                await pg.evaluate("() => %s.setSortModel([{ colId: 'NOTE', sort: 'asc' }])" % M)
                await pg.wait_for_function("() => { const d = document.querySelector('[data-host-head]'); return d && d.getAttribute('data-host-head') === 'asc'; }")
                await pg.hover(head("Book"))
                await pg.click(head("Book") + " .dg-hmenu")
                await pg.click(".dg-menu-item:has-text('Host column')")
                items = await pg.evaluate("() => Array.from(document.querySelectorAll('.dg-menu-item')).map((e) => e.textContent)")
                assert items[0].startswith("↩") or "Host column" in items[0], items
                await pg.click(".dg-menu-item:has-text('Deeper')")
                await pg.click(".dg-menu-item:has-text('Deepest')")
                assert await pg.evaluate("() => window.__harness.said") == "deepest BOOK"
                await pg.hover(head("Book"))
                await pg.click(head("Book") + " .dg-hmenu")
                await pg.click(".dg-menu-item:has-text('Host column')")
                await pg.keyboard.press("ArrowDown")
                await pg.keyboard.press("Enter")                                                       # the keys: Back
                assert await pg.evaluate("() => document.querySelector('.dg-menu-item:has(.dg-menu-label)') !== null")
                await pg.keyboard.press("Escape")
                assert pg.errors == [], pg.errors
                assert await pg.evaluate("window.__csp") == []
    browsers.run(go(), timeout=180)


def test_an_overlay_covers_the_rows_and_goes_away(browsers):
    async def go():
        async with browsers.page(390, 700, route=router()) as pg:
            await opened(pg, "?feature=extras&overlay=loading")
            assert await pg.evaluate("() => document.querySelector('.dg-overlay-loading .dg-overlay-text').textContent") == "Loading"
            r = await pg.evaluate("() => { const a = document.querySelector('.dg-overlay').getBoundingClientRect(), b = document.querySelector('.dg-scroll').getBoundingClientRect(); return a.left <= b.left + 1 && a.right >= b.right - 1; }")
            assert r
            await pg.evaluate("() => window.__harness.grid.setOverlay('error', { text: 'The server said no' })")
            assert await pg.evaluate("() => document.querySelector('.dg-overlay').getAttribute('role')") == "alert"
            await pg.evaluate("() => window.__harness.grid.setOverlay('custom', { render: (el) => { el.setAttribute('data-mine', '1'); } })")
            assert await pg.evaluate("() => !!document.querySelector('.dg-overlay[data-mine]')")
            await pg.evaluate("() => window.__harness.grid.setOverlay(null)")
            assert await pg.evaluate("() => document.querySelectorAll('.dg-overlay').length") == 0
            assert await pg.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1")
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=120)


SRC = "() => window.__harness.grid.model.rowModel.rows.map((r) => r.ID)"
OTHER = "() => window.__harness.other.model.rowModel.rows.map((r) => r.ID)"


async def grip_drag(pg, grid, r, x, y, steps=8):
    g = pg.locator("%s .dg-grip[data-r='%d']" % (grid, r))
    await g.scroll_into_view_if_needed()
    b = await g.bounding_box()
    await pg.mouse.move(b["x"] + b["width"] / 2, b["y"] + b["height"] / 2)
    await pg.mouse.down()
    await pg.mouse.move(x, y, steps=steps)
    await pg.mouse.up()
    await pg.evaluate(SETTLE)


async def cell_box(pg, grid, r, c=1):
    return await pg.locator("%s .dg-cell[data-r='%d'][data-c='%d']" % (grid, r, c)).first.bounding_box()


def test_rows_are_dragged_into_a_new_order_one_or_several_in_both_themes(browsers):
    async def go():
        for theme in ("simple", "simple-dark"):
            async with browsers.page(1000, 800, route=router()) as pg:
                await opened(pg, "?feature=rowdrag&theme=" + theme)
                assert await pg.evaluate("() => document.querySelectorAll('#stage > drishti-grid:first-child .dg-grip').length") > 5
                first = (await pg.evaluate(SRC))[:4]
                b = await cell_box(pg, "#stage > drishti-grid:first-child", 1)
                await grip_drag(pg, "#stage > drishti-grid:first-child", 3, b["x"] + 80, b["y"] + 3)           # the top quarter of row 1: before it
                assert (await pg.evaluate(SRC))[:4] == [first[0], first[3], first[1], first[2]]
                # several: select two rows and drag one of them to the bottom quarter of the last row
                ids = await pg.evaluate(SRC)
                await pg.evaluate("(ids) => window.__harness.grid.model.selection.selectAll(ids)", [ids[0], ids[1]])
                await pg.evaluate(SETTLE)
                last = await cell_box(pg, "#stage > drishti-grid:first-child", 6)
                await grip_drag(pg, "#stage > drishti-grid:first-child", 0, last["x"] + 80, last["y"] + last["height"] - 3)
                after = await pg.evaluate(SRC)
                assert after[:2] == [ids[2], ids[3]] and after.index(ids[0]) < after.index(ids[1]) and after.index(ids[0]) > 4, after
                assert "rows moved" in await toast(pg)
                # a sort refuses a new order, in words
                await pg.evaluate("() => window.__harness.grid.model.setSortModel([{ colId: 'QTY', sort: 'desc' }])")
                await pg.evaluate(SETTLE)
                keep = await pg.evaluate(SRC)
                b2 = await cell_box(pg, "#stage > drishti-grid:first-child", 1)
                await grip_drag(pg, "#stage > drishti-grid:first-child", 3, b2["x"] + 80, b2["y"] + 3)
                assert await pg.evaluate(SRC) == keep
                assert "Clear the sort" in await toast(pg)
                assert pg.errors == [], pg.errors
                assert await pg.evaluate("window.__csp") == []
    browsers.run(go(), timeout=240)


def test_the_keys_move_the_focused_row(browsers):
    async def go():
        async with browsers.page(1000, 800, route=router()) as pg:
            await opened(pg, "?feature=rowdrag")
            ids = await pg.evaluate(SRC)
            await pg.evaluate("() => window.__harness.grid.model.navigator.setFocus(2, 1)")
            await pg.locator("#stage > drishti-grid:first-child .dg-scroll").focus()
            await pg.keyboard.press("Control+Alt+ArrowDown")
            assert (await pg.evaluate(SRC))[2:4] == [ids[3], ids[2]]
            assert await pg.evaluate("() => window.__harness.grid.model.navigator.focus.row") == 3, "the focus follows the row"
            await pg.keyboard.press("Control+Alt+ArrowUp")
            await pg.keyboard.press("Control+Alt+ArrowUp")
            assert (await pg.evaluate(SRC))[1:3] == [ids[2], ids[1]]
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=120)


def test_rows_go_to_another_grid_and_onto_a_drop_zone(browsers):
    async def go():
        async with browsers.page(1000, 800, route=router()) as pg:
            await opened(pg, "?feature=rowdrag")
            ids = await pg.evaluate(SRC)
            other = await pg.evaluate(OTHER)
            o = await cell_box(pg, "#other", 1)
            await grip_drag(pg, "#stage > drishti-grid:first-child", 2, o["x"] + 80, o["y"] + o["height"] - 3)    # after the other's row 1
            moved = await pg.evaluate(OTHER)
            assert len(moved) == len(other) + 1 and moved[2] == ids[2], moved
            assert ids[2] not in await pg.evaluate(SRC), "a move takes it out of the first grid"
            z = await box(pg, "#zone")
            await grip_drag(pg, "#stage > drishti-grid:first-child", 0, z["x"] + 40, z["y"] + 10)
            assert await pg.evaluate("() => window.__harness.dropped") == [ids[0]]
            assert "dropped" in await toast(pg)
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=120)


def test_a_row_dropped_on_the_middle_of_a_tree_row_becomes_its_child_and_a_phone_drags_too(browsers):
    async def go():
        async with browsers.page(390, 900, route=router()) as pg:
            await opened(pg, "?feature=rowdrag&tree=1")
            T = "#tree"
            await pg.wait_for_function("() => document.querySelectorAll('#tree .dg-grip').length >= 4")
            names = await pg.evaluate("() => Array.from(document.querySelectorAll('#tree .dg-row')).map((r) => r.textContent.replace(/[⋮\\s]+/g, ' ').trim().slice(0, 12))")
            assert any("Root two" in n for n in names), names
            # Child one (display row 1) onto the middle of Root two (display row 3): its parent becomes r2
            tgt = await cell_box(pg, T, 3, 0)
            await grip_drag(pg, T, 1, tgt["x"] + 60, tgt["y"] + tgt["height"] / 2)
            parents = await pg.evaluate("() => Object.fromEntries(window.__harness.tree.model.rowModel.rows.map((r) => [r.id, r.parent]))")
            assert parents["c1"] == "r2" and parents["c2"] == "r1", parents
            # a row never becomes a child of its own child
            await pg.wait_for_function("() => document.querySelectorAll('#tree .dg-grip').length >= 4")
            rows = await pg.evaluate("() => Array.from({length: 6}, (_, i) => window.__harness.tree.model.rowAt(i)).filter(Boolean).map((x) => x.id)")
            i2, ic = rows.index("r2"), rows.index("c1")
            tgt = await cell_box(pg, T, ic, 0)
            await grip_drag(pg, T, i2, tgt["x"] + 60, tgt["y"] + tgt["height"] / 2)
            parents = await pg.evaluate("() => Object.fromEntries(window.__harness.tree.model.rowModel.rows.map((r) => [r.id, r.parent]))")
            assert parents["r2"] is None and parents["c1"] == "r2", parents
            assert "own child" in await pg.evaluate("() => document.querySelector('#tree .dg-toast').textContent")
            assert await pg.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1")
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=120)


def test_a_row_is_pinned_and_unpinned_from_the_menu_in_both_themes(browsers):
    async def go():
        for theme in ("simple", "simple-dark"):
            async with browsers.page(1000, 600, route=router()) as pg:
                await opened(pg, "?feature=extras&theme=" + theme)
                await pg.locator(".dg-cell[data-r='4'][data-c='1']").click(button="right")
                await pg.click(".dg-menu-item:has-text('Pin the row to the top')")
                await pg.wait_for_function("() => document.querySelectorAll('.dg-row.dg-pinned-top').length === 1")
                assert await pg.evaluate("() => document.querySelector('.dg-row.dg-pinned-top').textContent.indexOf('Rates-5') >= 0")
                await pg.locator(".dg-cell[data-r='6'][data-c='1']").click(button="right")
                await pg.click(".dg-menu-item:has-text('Pin the row to the bottom')")
                await pg.wait_for_function("() => document.querySelectorAll('.dg-row.dg-pinned-bottom').length === 1")
                await pg.locator(".dg-row.dg-pinned-top").click(button="right")
                await pg.click(".dg-menu-item:has-text('Unpin the row')")
                await pg.wait_for_function("() => document.querySelectorAll('.dg-row.dg-pinned-top').length === 0")
                assert await pg.evaluate("() => document.querySelectorAll('.dg-row.dg-pinned-bottom').length") == 1
                await pg.evaluate("() => window.__harness.grid.pinRow('Rates-7', null)")
                await pg.wait_for_function("() => document.querySelectorAll('.dg-row.dg-pinned-bottom').length === 0")
                assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=180)


def test_a_cell_takes_the_rows_below_it_and_a_span_cut_by_the_scroll_is_continued(browsers):
    async def go():
        for theme, width in (("simple", 1000), ("simple-dark", 1000), ("simple", 390)):
            async with browsers.page(width, 600, route=router()) as pg:
                await opened(pg, "?feature=spans&theme=" + theme)
                await pg.wait_for_function("() => document.querySelector('.dg-cell.dg-rspan')")
                first = await pg.evaluate("() => { const e = document.querySelector('.dg-cell[data-r=\\'0\\'][data-c=\\'1\\']'), r = e.getBoundingClientRect(); const rh = %s.viewport.rowHeight; return [e.classList.contains('dg-rspan'), Math.round(r.height), rh, document.querySelector('.dg-cell[data-r=\\'1\\'][data-c=\\'1\\']').classList.contains('dg-rspanned'), document.querySelector('.dg-cell[data-r=\\'2\\'][data-c=\\'1\\']').classList.contains('dg-rspanned'), document.querySelector('.dg-cell[data-r=\\'3\\'][data-c=\\'1\\']').classList.contains('dg-rspan')]; }" % M)
                assert first[0] and abs(first[1] - 3 * first[2]) <= 2 and first[3] and first[4] and first[5], first
                # scrolled so the first row drawn is inside a span that began above it: the span goes on from that row with the words of its first row
                seen = False
                for target in range(30, 44):
                    await pg.evaluate("(t) => { document.querySelector('.dg-scroll').scrollTop = %s.viewport.rowTop(t); }" % M, target)
                    await pg.evaluate(SETTLE)
                    info = await pg.evaluate("() => { const rows = Array.from(document.querySelectorAll('.dg-rows > .dg-row')).map((e) => e._dgRow), f = Math.min.apply(null, rows), e = document.querySelector('.dg-cell[data-r=\\'' + f + '\\'][data-c=\\'1\\']'); return [f, e.classList.contains('dg-rspan'), e.textContent]; }")
                    f = info[0]
                    if f % 20 <= 18 and (f % 20) % 3 != 0:
                        assert info[1] and info[2].strip() == "Rates" or info[2].strip() in ("FX", "Credit"), info
                        seen = True
                        break
                assert seen
                assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=180)


def test_aligned_grids_keep_widths_pins_and_scroll_together(browsers):
    async def go():
        async with browsers.page(420, 700, route=router()) as pg:
            await opened(pg, "?feature=align&theme=simple")
            await pg.wait_for_function("() => window.__harness.other && window.__harness.grid.model.columns.get('QTY')")
            await pg.evaluate(SETTLE)
            # a width set in the first grid shows in the second, and the second's pin goes back
            await pg.evaluate("() => { window.__harness.grid.model.columns.setWidth('QTY', 150); }")
            w = await pg.evaluate("() => window.__harness.other.model.columns.get('QTY').width")
            assert w == 150, w
            await pg.evaluate("() => { window.__harness.other.model.columns.pin('BOOK', 'left'); }")
            assert await pg.evaluate("() => window.__harness.grid.model.columns.get('BOOK').pinned") == "left"
            # horizontal scroll follows, both ways
            await pg.evaluate("() => { window.__harness.grid.body.scroller.scrollLeft = 120; }")
            await pg.wait_for_function("() => window.__harness.other.body.scroller.scrollLeft > 0")
            left = await pg.evaluate("() => [window.__harness.grid.body.scroller.scrollLeft, window.__harness.other.body.scroller.scrollLeft]")
            assert abs(left[0] - left[1]) <= 1, left
            await pg.evaluate("() => { window.__harness.other.body.scroller.scrollLeft = 30; }")
            await pg.wait_for_function("() => Math.abs(window.__harness.grid.body.scroller.scrollLeft - 30) <= 1")
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=120)


AUDIT = """() => {
  const bad = [];
  const name = (e) => (e.getAttribute('aria-label') || e.getAttribute('title') || (e.labels && e.labels[0] && e.labels[0].textContent) || e.textContent || '').trim();
  document.querySelectorAll('.dg-sidebar button, .dg-sidebar input, .dg-sidebar select, .dg-gw button, .dg-statuspanels button, .dg-gw').forEach((e) => {
    if (e.matches('.dg-gw')) { if (!e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby')) { bad.push('no name: ' + e.className); } return; }
    if (!name(e)) { bad.push('no name: ' + e.tagName + '.' + e.className); }
  });
  document.querySelectorAll('[aria-controls],[aria-labelledby],[aria-describedby]').forEach((e) => {
    ['aria-controls', 'aria-labelledby', 'aria-describedby'].forEach((a) => { const v = e.getAttribute(a); if (v && v.split(' ').some((id) => !document.getElementById(id))) { bad.push(a + ' points nowhere: ' + e.className); } });
  });
  document.querySelectorAll('[role=tab]').forEach((e) => { if (!e.closest('[role=tablist]')) { bad.push('tab outside a tablist'); } if (!e.hasAttribute('aria-selected')) { bad.push('tab without aria-selected'); } if (!e.getAttribute('aria-controls')) { bad.push('tab without aria-controls: ' + e.getAttribute('aria-label')); } });
  document.querySelectorAll('[role=tabpanel]').forEach((e) => { if (!e.id) { bad.push('tabpanel without id'); } if (!e.getAttribute('aria-labelledby') && !e.getAttribute('aria-label')) { bad.push('tabpanel without a name'); } });
  document.querySelectorAll('[role=tablist]').forEach((l) => { const t = Array.from(l.querySelectorAll('[role=tab]')); if (t.filter((x) => x.tabIndex === 0).length > 1) { bad.push('more than one tab in the tab order'); } });
  return bad;
}"""


def test_the_chrome_parts_have_names_roles_and_a_tab_order(browsers):
    async def go():
        async with browsers.page(1000, 700, route=router()) as pg:
            await opened(pg, "?feature=sidebar&open=columns&theme=simple")
            assert await pg.evaluate(AUDIT) == []
            # arrow keys move between the tabs (one tab is in the tab order); Home and End go to the ends
            await pg.evaluate("() => document.querySelector('.dg-sb-tab[aria-selected=true]').focus()")
            first = await pg.evaluate("() => document.activeElement.getAttribute('aria-label')")
            await pg.keyboard.press("ArrowDown")
            second = await pg.evaluate("() => document.activeElement.getAttribute('aria-label')")
            assert second and second != first, (first, second)
            await pg.keyboard.press("End")
            last = await pg.evaluate("() => document.activeElement.getAttribute('aria-label')")
            await pg.keyboard.press("Home")
            assert await pg.evaluate("() => document.activeElement.getAttribute('aria-label')") != last
            assert pg.errors == [], pg.errors
        async with browsers.page(1000, 700, route=router()) as pg:
            await opened(pg, "?feature=headings&theme=simple")
            assert await pg.evaluate(AUDIT) == []
        async with browsers.page(1000, 700, route=router()) as pg:
            await opened(pg, "?feature=extras&theme=simple")
            assert await pg.evaluate(AUDIT) == []
    browsers.run(go(), timeout=150)


def test_a_spanning_cell_says_how_many_rows_it_takes_and_the_covered_cells_are_hidden(browsers):
    async def go():
        async with browsers.page(1000, 600, route=router()) as pg:
            await opened(pg, "?feature=spans&theme=simple")
            await pg.wait_for_function("() => document.querySelector('.dg-cell.dg-rspan')")
            got = await pg.evaluate("() => [document.querySelector('.dg-cell.dg-rspan').getAttribute('aria-rowspan'), document.querySelector('.dg-cell.dg-rspanned').getAttribute('aria-hidden')]")
            assert got == ["3", "true"], got
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=90)
