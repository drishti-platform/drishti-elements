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
"""Heading drag, pin zones, the group well, locks and the keys (grid parity E18) in a real browser, in both Simple themes and at a phone width:

* a heading dragged beside another takes its place; dragged into the left or right pin zone it is pinned; dropped on the group well the rows are grouped;
* the locks refuse in words on the status line (Trade stays where it is, Desk keeps its pin, Note cannot be moved);
* Alt+Shift+Left/Right moves the focused cell's column, Alt+Shift+Home / End pin it, Alt+Shift+Down unpins it;
* a sort of two columns numbers them in the headings;
* at a phone width the touch screen does not drag (a tap sorts as before), the keys still work and nothing overflows the page."""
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
ORDER = "() => %s.columns.visible().map((c) => c.id)" % M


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
    await pg.wait_for_function("() => document.querySelector('.dg-groupwell')")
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


def test_a_heading_moves_pins_and_groups_in_both_simple_themes(browsers):
    async def go():
        for theme in ("simple", "simple-dark"):
            async with browsers.page(1000, 600, route=router()) as pg:
                await opened(pg, "?theme=" + theme)
                assert await pg.evaluate(ORDER) == ["ID", "DESK", "BOOK", "QTY", "MTM", "NOTE"]
                b = await box(pg, head("Desk"))
                await drag(pg, head("Qty"), b["x"] + 6, b["y"] + b["height"] / 2)            # onto the left half of Desk: before it
                assert await pg.evaluate(ORDER) == ["ID", "QTY", "DESK", "BOOK", "MTM", "NOTE"]
                assert await pg.evaluate("() => %s.sortModel.length" % M) == 0, "a drag does not sort"
                s = await box(pg, ".dg-scroll")
                await drag(pg, head("MTM"), s["x"] + s["width"] - 10, s["y"] + 12)           # the right pin zone
                assert await pg.evaluate("() => %s.columns.get('MTM').pinned" % M) == "right"
                await drag(pg, head("Book"), s["x"] + 10, s["y"] + 12)                        # the left zone: ID is locked at the front, so it is refused
                assert await pg.evaluate("() => %s.columns.get('BOOK').pinned || null" % M) is None
                assert "Trade stays where it is" in await status(pg)
                w = await box(pg, ".dg-groupwell")
                await drag(pg, head("Book"), w["x"] + 60, w["y"] + w["height"] / 2)           # the group well
                await pg.wait_for_function("() => document.querySelector('.dg-gw-chip')")
                assert await pg.evaluate("() => %s.rowModel.groupBy" % M) == ["BOOK"]
                assert "Rows grouped by Book" in await status(pg)
                await pg.click(".dg-gw-x")
                assert await pg.evaluate("() => %s.rowModel.groupBy.length" % M) == 0
                await pg.wait_for_function("() => !document.querySelector('.dg-gw-chip')")
                assert pg.errors == [], pg.errors
                assert await pg.evaluate("window.__csp") == []
    browsers.run(go(), timeout=180)


def test_the_locks_refuse_in_words(browsers):
    async def go():
        async with browsers.page(1000, 600, route=router()) as pg:
            await opened(pg)
            b = await box(pg, head("Book"))
            await drag(pg, head("Trade"), b["x"] + b["width"] - 6, b["y"] + 10)             # lockPosition
            assert await pg.evaluate(ORDER) == ["ID", "DESK", "BOOK", "QTY", "MTM", "NOTE"]
            await drag(pg, head("Note"), b["x"] + 6, b["y"] + 10)                            # movable: false
            assert await pg.evaluate(ORDER) == ["ID", "DESK", "BOOK", "QTY", "MTM", "NOTE"]
            s = await box(pg, ".dg-scroll")
            await drag(pg, head("Desk"), s["x"] + s["width"] - 10, s["y"] + 12)              # lockPinned: not into a zone
            assert await pg.evaluate("() => %s.columns.get('DESK').pinned || null" % M) is None
            assert "Desk stays unpinned" in await status(pg)
            await drag(pg, head("Qty"), s["x"] + s["width"] - 10, s["y"] + 12)
            assert await pg.evaluate("() => %s.columns.get('QTY').pinned" % M) == "right", "the others pin"
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=120)


def test_the_keys_and_the_sort_badges(browsers):
    async def go():
        async with browsers.page(1000, 600, route=router()) as pg:
            await opened(pg)
            await pg.evaluate("() => { const m = %s; m.navigator.setFocus(0, 3); }" % M)
            await pg.locator(".dg-scroll").focus()
            await pg.keyboard.press("Alt+Shift+ArrowLeft")
            await pg.evaluate(SETTLE)
            assert await pg.evaluate(ORDER) == ["ID", "DESK", "QTY", "BOOK", "MTM", "NOTE"]
            assert await pg.evaluate("() => %s.navigator.focus.col" % M) == 2, "the focus follows the column"
            await pg.keyboard.press("Alt+Shift+End")
            assert await pg.evaluate("() => %s.columns.get('QTY').pinned" % M) == "right"
            await pg.keyboard.press("Alt+Shift+ArrowDown")
            assert await pg.evaluate("() => %s.columns.get('QTY').pinned || null" % M) is None
            for _ in range(6):                                                                # Qty steps left to the front, where Trade is locked: refused
                await pg.keyboard.press("Alt+Shift+ArrowLeft")
            assert "Trade stays where it is" in await status(pg)
            assert (await pg.evaluate(ORDER))[:2] == ["ID", "QTY"]
            await pg.click(head("Book") + " .dg-hlabel")
            await pg.click(head("Qty") + " .dg-hlabel", modifiers=["Shift"])
            await pg.evaluate(SETTLE)
            ranks = await pg.evaluate("() => Array.from(document.querySelectorAll('.dg-sortn')).map((e) => e.textContent)")
            assert sorted(ranks) == ["1", "2"], ranks
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=120)


def test_a_phone_taps_to_sort_and_keeps_the_keys(browsers):
    async def go():
        async with browsers.page(390, 700, route=router()) as pg:
            await opened(pg)
            await pg.evaluate("""() => {
              const c = document.querySelector('.dg-hcell.dg-leaf[data-c="3"]'), r = c.getBoundingClientRect();
              const ev = (t, x, el) => el.dispatchEvent(new PointerEvent(t, { bubbles: true, button: 0, pointerType: 'touch', clientX: x, clientY: r.top + 10 }));
              ev('pointerdown', r.left + 10, c); ev('pointermove', r.left - 80, window); ev('pointerup', r.left - 80, window);
            }""")
            assert await pg.evaluate("() => document.querySelectorAll('.dg-hghost').length") == 0, "a touch does not drag"
            await pg.click(head("Qty") + " .dg-hlabel")
            await pg.evaluate(SETTLE)
            assert await pg.evaluate("() => %s.sortModel.length" % M) == 1, "a tap sorts"
            await pg.evaluate("() => { %s.navigator.setFocus(0, 3); }" % M)
            await pg.locator(".dg-scroll").focus()
            await pg.keyboard.press("Alt+Shift+ArrowLeft")
            assert await pg.evaluate(ORDER) == ["ID", "DESK", "QTY", "BOOK", "MTM", "NOTE"]
            assert await pg.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1")
            assert await pg.evaluate("() => !!document.querySelector('.dg-groupwell')")
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=120)
