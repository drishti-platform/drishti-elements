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
"""Sticky group rows and pinned bottom rows (grid parity E09, the slice), in a real browser under the strict CSP, on tests/support/drishti_grid-groups.html
(3 desks by 4 books by 20 trades, grouped by desk and book):

* scrolled into a book, the desk row and the book row are drawn under the headings, outermost first; at the top there are none;
* the pinned bottom row stays in view whatever the scroll, and shows the figure the stand-in server gave (the grid sums nothing for it);
* keys: ArrowUp to a row under the sticky rows scrolls it out from under them; a click on a sticky row goes to its group;
* the same on a phone width and in both Simple themes (simple, simple-dark)."""

from pathlib import Path

import pytest

pytestmark = pytest.mark.spread

STATIC = Path(__file__).resolve().parents[1]
ORIGIN = "http://render.test"
PAGE = "/tests/support/drishti_grid-groups.html"
HEADERS = {"content-security-policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:"}
TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "application/javascript", ".json": "application/json"}
CSP_JS = ("window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));")
READY = "() => window.__harness && window.__harness.ready && document.querySelector('.dg-row')"
STICKY = "() => Array.from(document.querySelectorAll('.dg-sticky-row')).map((e) => e.querySelector('.dg-text').textContent)"
SETTLE = "() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30))))"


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


async def scroll_to(pg, row):
    await pg.evaluate("(r) => { const g = window.__harness.grid; document.querySelector('.dg-scroll').scrollTop = g.model.viewport.rowTop(r); }", row)
    await pg.evaluate(SETTLE)


def test_sticky_rows_and_the_pinned_bottom_row_in_both_simple_themes(browsers):
    async def go():
        for theme in ("simple", "simple-dark"):
            async with browsers.page(1000, 600, route=router()) as pg:
                await opened(pg, "?theme=" + theme)
                assert await pg.evaluate(STICKY) == [], "at the top there is nothing to stick"
                await scroll_to(pg, 9)                                          # inside the first book of the first desk
                names = await pg.evaluate(STICKY)
                assert len(names) == 2 and names[0].startswith("Rates") and "Rates book 1" in names[1], names
                bottom = await pg.evaluate("() => Array.from(document.querySelectorAll('.dg-foot .dg-cell')).map((e) => e.textContent)")
                assert bottom[0] == "All desks" and bottom[-1].replace(",", "") == "98765", bottom
                before = await pg.evaluate("() => document.querySelector('.dg-foot').getBoundingClientRect().bottom")
                await scroll_to(pg, 100)
                after = await pg.evaluate("() => document.querySelector('.dg-foot').getBoundingClientRect().bottom")
                box = await pg.evaluate("() => document.querySelector('.dg-scroll').getBoundingClientRect().bottom")
                assert abs(before - after) < 2 and abs(after - box) < 2, (before, after, box)
                names = await pg.evaluate(STICKY)
                assert len(names) == 2 and names[0].startswith("FX") and "FX book" in names[1], names
                look = await pg.evaluate("() => { const c = getComputedStyle(document.querySelector('.dg-sticky-row .dg-cell')); return [c.backgroundColor, getComputedStyle(document.querySelector('.dg-sticky-row')).fontWeight]; }")
                assert look[0] not in ("rgba(0, 0, 0, 0)", "transparent") and int(look[1]) >= 600, look
                assert await pg.evaluate("() => document.querySelector('.dg-sticky').getAttribute('aria-hidden')") == "true"
                assert pg.errors == [], pg.errors
                assert await pg.evaluate("window.__csp") == []
    browsers.run(go(), timeout=180)


def test_keys_and_a_click_stay_clear_of_the_sticky_rows(browsers):
    async def go():
        async with browsers.page(1000, 600, route=router()) as pg:
            await opened(pg)
            await scroll_to(pg, 30)
            row = await pg.evaluate("() => { const g = window.__harness.grid, vp = g.model.viewport; return vp.indexAt(vp.scrollTop) + 1; }")
            await pg.evaluate("(r) => { const g = window.__harness.grid; g.model.navigator.setFocus ? g.model.navigator.setFocus(r, 2) : (g.model.navigator.focus = { row: r, col: 2 }); }", row)
            await pg.focus(".dg-scroll")
            for _ in range(6):
                await pg.keyboard.press("ArrowUp")
            await pg.evaluate(SETTLE)
            f = await pg.evaluate("() => window.__harness.grid.model.navigator.focus.row")
            cell = await pg.evaluate("(r) => { const e = document.querySelector('.dg-cell[data-r=\"' + r + '\"][data-c=\"2\"]'); return e ? e.getBoundingClientRect().top : null; }", f)
            under = await pg.evaluate("() => { const s = document.querySelector('.dg-sticky'); const r = s.getBoundingClientRect(); return r.top + s.querySelectorAll('.dg-sticky-row').length * s.querySelector('.dg-sticky-row').offsetHeight; }")
            assert cell is None or cell >= under - 1, (f, cell, under)         # the focused row is never hidden under the sticky rows
            await pg.click(".dg-sticky-row[data-sticky]")
            await pg.evaluate(SETTLE)
            top = await pg.evaluate("() => { const vp = window.__harness.grid.model.viewport; return vp.indexAt(vp.scrollTop); }")
            assert top <= 25, top                                                # went to the group's own row
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=120)


def test_phone_width_and_no_option_means_no_change(browsers):
    async def go():
        async with browsers.page(390, 700, route=router()) as pg:
            await opened(pg)
            await scroll_to(pg, 9)
            names = await pg.evaluate(STICKY)
            assert len(names) == 2, names
            sw = await pg.evaluate("() => document.querySelector('.dg-sticky').scrollWidth <= document.querySelector('.dg-canvas').scrollWidth + 1")
            assert sw is True
            assert pg.errors == [], pg.errors
        async with browsers.page(1000, 600, route=router()) as pg:
            await opened(pg, "?sticky=0&bottom=0")
            await scroll_to(pg, 9)
            assert await pg.evaluate(STICKY) == []
            assert await pg.evaluate("() => document.querySelectorAll('.dg-foot, .dg-sticky').length") == 0         # a grid without the options is as it was
    browsers.run(go(), timeout=120)


def test_footers_wide_group_rows_and_the_grand_row_in_both_simple_themes(browsers):
    async def go():
        for theme in ("simple", "simple-dark"):
            async with browsers.page(1000, 600, route=router()) as pg:
                await opened(pg, "?theme=" + theme + "&footers=1&display=wide&grand=bottom")
                wide = await pg.evaluate("() => { const r = document.querySelector('.dg-k-group.dg-wide-row'); const c = r.querySelectorAll('.dg-cell'); return [c.length, c[0].getBoundingClientRect().width, r.getBoundingClientRect().width, c[0].textContent]; }")
                assert wide[0] == 1 and wide[1] >= wide[2] - 2 and "Rates" in wide[3], wide
                await scroll_to(pg, 20)
                foot = await pg.evaluate("() => { const r = document.querySelector('.dg-k-footer'); return r ? Array.from(r.querySelectorAll('.dg-cell')).map((e) => e.textContent) : null; }")
                assert foot and foot[0].startswith("Total Rates book 1") and foot[-1].replace(",", "") == "2410", foot      # 20 x (100 + 10) + (1..20) = 2410: the book's own figure
                grand = await pg.evaluate("() => Array.from(document.querySelectorAll('.dg-foot .dg-grand .dg-cell')).map((e) => e.textContent)")
                assert grand and grand[0] == "Total" and grand[-1].replace(",", "") == "424242", grand            # the server's figure, never summed
                look = await pg.evaluate("() => [getComputedStyle(document.querySelector('.dg-k-footer .dg-cell')).fontWeight, getComputedStyle(document.querySelector('.dg-grand .dg-cell')).fontWeight]")
                assert int(look[0]) >= 600 and int(look[1]) >= 600, look
                assert pg.errors == [], pg.errors
                assert await pg.evaluate("window.__csp") == []
    browsers.run(go(), timeout=180)


def test_keys_over_footers_and_the_phone(browsers):
    async def go():
        async with browsers.page(390, 700, route=router()) as pg:
            await opened(pg, "?footers=1&display=wide&grand=top")
            await pg.focus(".dg-scroll")
            for _ in range(4):
                await pg.keyboard.press("ArrowDown")
            await pg.evaluate(SETTLE)
            f = await pg.evaluate("() => window.__harness.grid.model.navigator.focus.row")
            assert f >= 1
            top = await pg.evaluate("() => document.querySelector('.dg-head .dg-grand') !== null")
            assert top is True
            ov = await pg.evaluate("() => document.querySelector('.dg-scroll').scrollWidth - document.querySelector('.dg-scroll').clientWidth")
            assert ov >= 0
            assert pg.errors == [], pg.errors
        async with browsers.page(1000, 600, route=router()) as pg:
            await opened(pg)
            assert await pg.evaluate("() => document.querySelectorAll('.dg-k-footer, .dg-wide-row, .dg-grand').length") == 0      # the options off: as it was
    browsers.run(go(), timeout=120)


def test_state_two_brings_back_the_open_groups_and_the_scroll_with_and_without_sticky_rows(browsers):
    async def go():
        for theme, width, sticky in (("simple", 1000, 0), ("simple-dark", 1000, 0), ("simple", 390, 0), ("simple", 1000, 1), ("simple-dark", 390, 1)):
            async with browsers.page(width, 600, route=router()) as pg:
                await opened(pg, "?sticky=%d&theme=%s" % (sticky, theme))
                await pg.evaluate("() => { const g = window.__harness.grid; g.model.rowModel.setExpanded(['FX'], false); }")
                await scroll_to(pg, 30)
                before = await pg.evaluate("() => { const g = window.__harness.grid, s = document.querySelector('.dg-scroll'); window.__st = JSON.parse(JSON.stringify(g.getState())); return [g.model.rowCount(), s.scrollTop, window.__st.version, window.__st.open.toggled.length]; }")
                assert before[2] == 2 and before[3] == 1, before
                await pg.evaluate("() => { const g = window.__harness.grid; g.model.rowModel.expandToLevel(0); document.querySelector('.dg-scroll').scrollTop = 0; }")
                await pg.evaluate("() => window.__harness.grid.setState(window.__st)")
                await pg.evaluate(SETTLE)
                after = await pg.evaluate("() => [window.__harness.grid.model.rowCount(), document.querySelector('.dg-scroll').scrollTop]")
                assert after[0] == before[0] and abs(after[1] - before[1]) < 2, (before, after)
                assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=180)


def test_groups_follow_their_figure_and_a_median_is_drawn_in_both_themes_and_on_a_phone(browsers):
    async def go():
        for theme, width in (("simple", 1000), ("simple-dark", 1000), ("simple", 390)):
            async with browsers.page(width, 600, route=router()) as pg:
                await opened(pg, "?sticky=0&bottom=0&theme=" + theme)
                # the desks' figures: Rates 100s, FX 200s, Credit 300s; the figure sorted descending puts Credit first, ascending Rates first
                for sort, want in (("desc", ["Credit", "FX", "Rates"]), ("asc", ["Rates", "FX", "Credit"])):
                    await pg.evaluate("(s) => { const m = window.__harness.grid.model; m.rowModel.expandToLevel(0); m.setSortModel([{ colId: 'MTM', sort: s }]); }", sort)
                    await pg.evaluate(SETTLE)
                    got = await pg.evaluate("() => Array.from(document.querySelectorAll('.dg-row.dg-k-group')).map((e) => e.querySelector('.dg-text').textContent)")
                    assert [x.split(' (')[0] for x in got[:3]] == want, (theme, width, sort, got)
                await pg.evaluate("() => { const m = window.__harness.grid.model; m.setSortModel([]); m.columns.get('MTM').aggFunc = 'median'; m.setRowGroups(['DESK']); m.rowModel.expandToLevel(0); }")
                await pg.evaluate(SETTLE)
                med = await pg.evaluate("() => window.__harness.grid.model.rowAt(0).aggregates.MTM")
                assert med == 135.5, med                                                   # Rates: 100 + book * 10 + trade, 80 trades: the middle two are 135 and 136
                assert await pg.evaluate("() => document.querySelector('.dg-row.dg-k-group .dg-num') !== null")
                assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=180)
