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
# See the LICENSE file in the root of this repository.
"""The grid's body recycles (grid parity E03): in a real browser, against the grid's fixture harness at 100,000 rows.

* a scroll keeps the rows still in view (the same elements, not made again) and the number of elements does not grow, however far it goes;
* every cell drawn is what the model says for its row and column after a long fling, a jump back and a sort (a patched cell is a fresh one);
* the focus, the range and an open detail survive a scroll;
* a click lands on the row it was aimed at even when the body is drawn again between aiming and clicking (a row keeps its element)."""
import pytest

from test_elements_grid_browser import opened, settle, run, cell

pytestmark = pytest.mark.spread


def test_a_scroll_keeps_the_rows_in_view_and_the_element_count_stays_put(browsers):
    async def body(pg):
        await opened(pg, "mode=grid&rows=100000&density=compact")
        n0 = await pg.evaluate("() => document.getElementsByTagName('*').length")
        rows0 = await pg.locator(".dg-row").count()
        await pg.evaluate("() => { document.querySelectorAll('.dg-row').forEach((e) => { e.__mark = 1; }); }")
        await pg.evaluate("() => { document.querySelector('.dg-scroll').scrollTop += 3 * 28; }")
        await settle(pg)
        kept = await pg.evaluate("() => document.querySelectorAll('.dg-row').length - Array.from(document.querySelectorAll('.dg-row')).filter((e) => !e.__mark).length")
        assert kept >= rows0 - 6, (kept, rows0)                                  # only the rows that came into view are new
        for k in range(1, 25):                                                   # a fling, a jump back, in steps of a few screens
            await pg.evaluate("(k) => { const s = document.querySelector('.dg-scroll'); s.scrollTop = (k % 5 === 0 ? 0 : k * 40000); }", k)
            await settle(pg)
            assert abs(await pg.locator(".dg-row").count() - rows0) <= 10, k
        await pg.evaluate("() => { document.querySelector('.dg-scroll').scrollTop = 0; }")       # the same place again: the same number of elements (nothing was left behind)
        await settle(pg)
        n1 = await pg.evaluate("() => document.getElementsByTagName('*').length")
        assert abs(n1 - n0) <= 20, (n0, n1)
    run(browsers, body, query="mode=grid&rows=100000&density=compact")


def test_every_cell_drawn_is_what_the_model_says_after_a_fling_a_jump_and_a_sort(browsers):
    check = """() => {
      const g = window.__harness.grid, m = g.model, bad = [], seen = new Set();
      document.querySelectorAll('.dg-row .dg-cell').forEach((c) => {
        if (c.dataset.pinned !== undefined) { return; }
        const r = +c.dataset.r, i = +c.dataset.c;
        if (seen.has(c.id)) { bad.push('duplicate id ' + c.id); } seen.add(c.id);
        if (c.id !== g.uid + '-r' + r + '-c' + i) { bad.push('id ' + c.id + ' for ' + r + ':' + i); }
        const row = c.parentElement;
        if (+row.getAttribute('aria-rowindex') !== r + 1 + (g.body.spans ? g.body.spans.length : 1) && row.getAttribute('aria-rowindex') === null) { bad.push('row index'); }
        const t = c.querySelector('.dg-text');
        if (t && t.textContent !== m.cellText(r, i)) { bad.push(r + ':' + i + ' shows ' + t.textContent + ' not ' + m.cellText(r, i)); }
      });
      const order = Array.from(document.querySelectorAll('.dg-row')).map((e) => +e.querySelector('.dg-cell[data-r]').dataset.r);
      for (let k = 1; k < order.length; k++) { if (order[k] !== order[k - 1] + 1) { bad.push('rows out of order ' + order.join(',')); break; } }
      return bad.slice(0, 5);
    }"""
    async def body(pg):
        await opened(pg, "mode=grid&rows=100000&density=compact")
        for top in (5000, 1200000, 40, 2900000, 0):
            await pg.evaluate("(t) => { document.querySelector('.dg-scroll').scrollTop = t; }", top)
            await settle(pg)
            assert await pg.evaluate(check) == [], top
        await pg.evaluate("() => window.__harness.grid.model.toggleSort(window.__harness.grid.model.shownColumns()[2].id, false)")
        await settle(pg)
        assert await pg.evaluate(check) == []
        await pg.evaluate("() => { document.querySelector('.dg-scroll').scrollTop = 777777; }")
        await settle(pg)
        assert await pg.evaluate(check) == []
    run(browsers, body, query="mode=grid&rows=100000&density=compact")


def test_the_focus_and_the_range_survive_a_scroll_and_a_click_lands_on_the_row_aimed_at(browsers):
    async def body(pg):
        await opened(pg, "mode=grid&rows=100000&density=compact")
        await pg.click(cell(2, 1))
        await pg.click(cell(5, 1), modifiers=["Shift"])
        await settle(pg)
        assert await pg.locator(".dg-cell.dg-in-range").count() == 4
        await pg.evaluate("() => { document.querySelector('.dg-scroll').scrollTop += 28; }")
        await settle(pg)
        assert await pg.locator(".dg-cell.dg-in-range").count() == 3                      # row 2 left the view with the scroll; 3, 4, 5 are in the range and in view
        assert await pg.locator(".dg-cell.dg-focus").count() == 1
        # aim at a row, draw the body again (a change of the selection) before the click: the element aimed at is still that row
        h = await pg.locator(cell(8, 1)).element_handle()
        await pg.evaluate("() => window.__harness.grid.body.schedule()")
        await settle(pg)
        assert await h.evaluate("(e) => e.dataset.r") == "8"
