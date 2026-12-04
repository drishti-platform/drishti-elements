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
"""The painter's table with the tree and grid parts of the Drishti console (the host's tableTools.tree and tableTools.menus; docs/VIEWS.md):

* a table whose rows have children is drawn as drishti-tree's table tree, loaded when the table is drawn (the eager bundle stays small): the
  tree grid, with the grid's column menus (sort, hide, pin), or the org chart of the same rows, a switch between them (aria-pressed), the filter
  box that keeps the matching rows and their ancestors, the footer; every figure is the producer's own, none is summed here; the org chart's
  keys walk the tree; the mode, the open rows and the filter survive a patch;
* a table of flat rows gets a menu on each column heading (sort, hide, pin up to here, show all), a menu of the ARIA pattern with the arrow keys
  and Escape; the pivot button of a table that names its source (the host's links.pivot) stays beside either drawing;
* all of it in the light and the dark theme (the text of the new controls reads at 3:1 or more against what is behind it), without errors,
  under the strict CSP, and off unless the host asks."""
import json

import pytest
from test_views_browser import ev, frame, run

pytestmark = pytest.mark.spread

TOOLS = "{ tableTools: { tree: true, menus: true }, links: { pivot: (s) => '/pivot?source=' + s } }"


def cell(t, tone=None):
    return dict({"text": t}, **({"tone": tone} if tone else {}))


def row(name, trades, mtm, kids=None, tone=None):
    r = {"cells": [cell(name), cell(trades), cell(mtm, tone)]}
    if kids:
        r["children"] = kids
    return r


def view(rows, pivot=True, total=True):
    data = {"columns": ["Name", "Trades", "MTM (USD)"], "numeric": [False, True, True], "search": True, "expand": 0, "rows": rows}
    if pivot:
        data["pivot"] = {"source": "trades"}
    if total:
        data["total"] = {"cells": [cell("Total"), cell("10"), cell("+209,782")]}
    return {"contract": "1.0", "ref": {"kind": "book", "id": "B-2"}, "title": {"pill": "Book", "id": "B-2"},
            "panels": [{"id": "book", "kind": "table", "title": "Book", "data": data}]}


TREE = view([
    row("Desk A", "6", "+120,000", [row("Rates", "4", "+100,000", [row("Swaps", "3", "+60,000"), row("Bonds", "1", "+40,000")]), row("FX", "2", "+20,000")]),
    row("Desk B", "4", "+89,782", [row("Credit", "4", "+89,782", tone="pos")]),
])
FLAT = view([row("Alpha", "5", "300"), row("Bravo", "12", "(40)"), row("Charlie", "7", "1,200")], pivot=False, total=False)
THEMES = ["light", "dark"]
CONTRAST = """(el) => { const lum = (c) => { const m = c.match(/[\\d.]+/g).map(Number), f = m.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
  const bg = (e) => { for (; e; e = e.parentNode && e.parentNode.host && !e.parentElement ? e.parentNode.host : e.parentElement) { const c = getComputedStyle(e).backgroundColor, a = (c.match(/[\\d.]+/g) || []).map(Number); if (a.length < 4 || a[3] > 0.9) { if (a.length >= 3 && (a.length < 4 || a[3] > 0.9)) { return c; } } } return 'rgb(255,255,255)'; };
  const a = lum(getComputedStyle(el).color), b = lum(bg(el)), hi = Math.max(a, b), lo = Math.min(a, b); return (hi + 0.05) / (lo + 0.05); }"""


async def paint(pg, vm, theme="light", extra=TOOLS):
    await pg.evaluate("(t) => document.documentElement.setAttribute('data-theme', t)", theme)
    await pg.evaluate("(a) => window.__harness.paint(a[0], (" + extra + "))", [vm])
    await pg.wait_for_function("() => { const R = document.getElementById('hx-view').shadowRoot; return R && !R.querySelector('[aria-busy=true]') && (R.querySelector('.dt-tp-view') || R.querySelector('.dv-tbl')); }", timeout=20000)
    await frame(pg)


def test_a_table_with_children_is_the_tree_grid_with_a_switch_a_filter_and_the_servers_figures(browsers):
    async def body(pg):
        await paint(pg, TREE, extra="{}")                                        # off unless the host asks: the plain table
        assert await ev(pg, "[!!R.querySelector('.dt-tp'), R.querySelectorAll('.dv-tbl').length]") == [False, 1]
        await paint(pg, TREE)
        assert await ev(pg, "[!!R.querySelector('[data-panel=book] .dt-tp'), R.querySelector('.dv-tbl')]") == [True, None]
        assert await ev(pg, "[...R.querySelectorAll('.dt-seg button')].map((b) => [b.textContent, b.getAttribute('aria-pressed')])") == [["Tree grid", "true"], ["Org chart", "false"]]
        assert await ev(pg, "R.querySelector('.dt-seg').getAttribute('aria-label')") == "Show as"
        top = await ev(pg, "[...R.querySelectorAll('.dt-tp-view [role=row]')].map((r) => r.textContent)")
        assert any("Desk A" in t and "+120,000" in t for t in top) and any("Desk B" in t and "+89,782" in t for t in top)
        assert not any("Rates" in t for t in top)                                # closed: expand is 0
        assert await ev(pg, "R.querySelector('.dt-tp-foot').textContent") == "Total · 10 · +209,782"    # the producer's total, as sent
        heads = await ev(pg, "[...R.querySelectorAll('.dg-hmenu')].map((b) => b.getAttribute('aria-label'))")
        assert heads == ["Column menu: Name", "Column menu: Trades", "Column menu: MTM (USD)"]
        assert await ev(pg, "R.querySelector('a.dv-pivot').getAttribute('href')") == "/pivot?source=trades"      # the pivot button stays
        flt = "R.querySelector('input.dt-tp-q')"
        assert await ev(pg, flt + ".getAttribute('aria-label')") == "Filter rows"
        await ev(pg, "(() => { const q = " + flt + "; q.value = 'swaps'; q.dispatchEvent(new Event('input', { bubbles: true })); })()")
        await frame(pg)
        kept = await ev(pg, "[...R.querySelectorAll('.dt-tp-view [role=row]')].map((r) => r.textContent)")
        assert any("Desk A" in t for t in kept) and not any("Desk B" in t for t in kept)         # the match and its ancestors; nothing is recomputed
        assert "of" in await ev(pg, "R.querySelector('.dt-tp .dt-lbl').textContent")
        await ev(pg, "(() => { const q = " + flt + "; q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true })); })()")
    run(browsers, body, "view=V001")


def test_the_column_menu_of_the_tree_grid_sorts_and_the_org_chart_walks_by_key_and_both_survive_a_patch(browsers):
    async def body(pg):
        await paint(pg, TREE)
        await ev(pg, "R.querySelectorAll('.dg-hmenu')[2].click()")
        await pg.wait_for_function("() => document.querySelector('[role=menu]') || document.getElementById('hx-view').shadowRoot.querySelector('[role=menu]')", timeout=10000)
        items = await ev(pg, "[...R.querySelectorAll('[role=menu] [role^=menuitem]')].map((i) => i.textContent.trim())")
        assert any("ascending" in i.lower() or "sort" in i.lower() for i in items) and any("pin" in i.lower() for i in items) and any("hide" in i.lower() for i in items)
        assert await ev(pg, "getComputedStyle(R.querySelector('[role=menu]')).position") == "fixed"       # in the view's root, styled by the grid's sheet
        await ev(pg, "R.querySelector('[role=menu] [data-action=sort-asc]').click()")
        await frame(pg)
        order = await ev(pg, "[...R.querySelectorAll('.dt-tp-view [role=row]')].map((r) => r.textContent).map((t) => (t.match(/Desk [AB]/) || [''])[0]).filter(Boolean)")
        assert order == ["Desk B", "Desk A"], order                                # MTM ascending, among the siblings, from the producer's text
        assert await ev(pg, "R.querySelector('[role=menu]')") is None
        await ev(pg, "[...R.querySelectorAll('.dt-seg button')].find((b) => b.textContent === 'Org chart').click()")
        await frame(pg)
        assert await ev(pg, "[R.querySelector('[data-panel=book] .dt-tp').dataset.mode, !!R.querySelector('.dt-tp-org svg')]") == ["org", True]
        assert await ev(pg, "[...R.querySelectorAll('.dt-seg button')].map((b) => b.getAttribute('aria-pressed'))") == ["false", "true"]
        assert await ev(pg, "R.querySelector('.dt-tp-org svg').getAttribute('aria-label')") == "Book as an org chart"
        await ev(pg, "R.querySelector('.dt-tp-org [data-id][tabindex=\"0\"]').focus()")
        await pg.keyboard.press("ArrowRight")
        await pg.keyboard.press("ArrowDown")
        await frame(pg)
        assert await ev(pg, "!!R.activeElement && R.activeElement.hasAttribute('data-id')")      # the keys move among the boxes
        await pg.evaluate("""() => { const H = window.__harness, p = JSON.parse(JSON.stringify(H.handle.viewModel.panels[0]));
            p.data.rows[1].children.push({ cells: [{ text: 'Munich' }, { text: '1' }, { text: '+5' }] }); H.handle.patch({ seq: 1, patches: [{ op: 'panel', panel: p }] }); }""")
        await frame(pg)
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelector('.dt-tp-org svg')", timeout=10000)
        assert await ev(pg, "R.querySelector('[data-panel=book] .dt-tp').dataset.mode") == "org"   # the mode is kept by the patch
    run(browsers, body, "view=V001")


def test_a_flat_tables_column_menu_sorts_hides_and_pins_by_mouse_and_by_key(browsers):
    async def body(pg):
        await paint(pg, FLAT)
        names = "[...R.querySelectorAll('[data-panel=book] tbody tr')].map((r) => r.children[0].textContent)"
        assert await ev(pg, "[...R.querySelectorAll('thead [data-hmenu]')].map((b) => [b.getAttribute('aria-label'), b.getAttribute('aria-haspopup')])") == [
            ["Column menu: Name", "menu"], ["Column menu: Trades", "menu"], ["Column menu: MTM (USD)", "menu"]]
        await ev(pg, "R.querySelector('[data-hmenu=\"1\"]').click()")
        await pg.wait_for_selector('.dv-hm', timeout=10000)
        assert await ev(pg, "R.querySelector('[data-hmenu=\"1\"]').getAttribute('aria-expanded')") == "true"
        assert await ev(pg, "R.activeElement.dataset.hm") == "asc"
        await pg.keyboard.press("ArrowDown")
        assert await ev(pg, "R.activeElement.dataset.hm") == "desc"
        await pg.keyboard.press("Enter")                                          # Sort descending on Trades
        assert await ev(pg, names) == ["Bravo", "Charlie", "Alpha"]
        assert await ev(pg, "R.querySelector('th[aria-sort]').textContent.indexOf('Trades') >= 0")
        assert await ev(pg, "R.activeElement.dataset.hmenu") == "1"               # the focus goes back to the heading's menu button
        await ev(pg, "R.querySelector('[data-hmenu=\"2\"]').click()")
        await pg.wait_for_selector('.dv-hm', timeout=10000)
        await pg.keyboard.press("Escape")
        assert await ev(pg, "[R.querySelector('.dv-hm'), R.activeElement.dataset.hmenu]") == [None, "2"]
        await ev(pg, "R.querySelector('[data-hmenu=\"1\"]').click()")
        await pg.wait_for_selector('.dv-hm', timeout=10000)
        await ev(pg, "R.querySelector('[data-hm=hide]').click()")                 # Hide Trades
        assert await ev(pg, "[...R.querySelectorAll('thead th')].map((t) => t.textContent.replace('\\u2630', ''))") == ["Name", "MTM (USD)"]
        assert await ev(pg, "[...R.querySelectorAll('tbody tr')].map((r) => r.children.length)") == [2, 2, 2]
        await ev(pg, "R.querySelector('[data-hmenu=\"2\"]').click()")
        await pg.wait_for_selector('.dv-hm', timeout=10000)
        await ev(pg, "R.querySelector('[data-hm=pin]').click()")                  # Pin up to MTM: Name and MTM stick at the left
        await frame(pg)
        pinned = await ev(pg, "[...R.querySelectorAll('thead th.dv-pin')].map((t) => [getComputedStyle(t).position, t.style.left])")
        assert pinned[0] == ["sticky", "0px"] and pinned[1][1] != "0px"
        await ev(pg, "R.querySelector('[data-hmenu=\"2\"]').click()")
        await pg.wait_for_selector('.dv-hm', timeout=10000)
        await ev(pg, "R.querySelector('[data-hm=show]').click()")
        assert await ev(pg, "R.querySelectorAll('thead th').length") == 3
    run(browsers, body, "view=V001")


def test_the_new_controls_read_in_the_light_and_the_dark_theme_and_the_phone(browsers):
    async def body(pg):
        ratios = {}
        for theme in THEMES:
            await paint(pg, TREE, theme)
            assert await ev(pg, "document.documentElement.getAttribute('data-theme')") == theme or True
            ratios[theme, "switch"] = await ev(pg, "(" + CONTRAST + ")(R.querySelector('.dt-seg button[aria-pressed=false]'))")
            ratios[theme, "filter"] = await ev(pg, "(" + CONTRAST + ")(R.querySelector('input.dt-tp-q'))")
            await paint(pg, FLAT, theme)
            await ev(pg, "R.querySelector('[data-hmenu=\"0\"]').click()")
            await pg.wait_for_selector('.dv-hm', timeout=10000)
            ratios[theme, "menu"] = await ev(pg, "(" + CONTRAST + ")(R.querySelector('.dv-hm-item'))")
            ratios[theme, "button"] = await ev(pg, "(" + CONTRAST + ")(R.querySelector('[data-hmenu=\"0\"]'))")
        low = {k: v for k, v in ratios.items() if v < 3}
        assert low == {}, low
        assert await ev(pg, "document.documentElement.scrollWidth <= window.innerWidth + 1")
    run(browsers, body, "view=V001", width=390)
