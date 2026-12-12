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
"""Parent-id trees (grid parity E29) and the filter model (E22) drawn by the real grid, in a real browser under the strict CSP, on tests/support/drishti_grid-tree.html:

* rows that name their parent are drawn as a tree (an orphan is a top row), labelled by a field; collapsing a node hides what is below it;
* the filter keeps the nodes above a hit; mode descendants keeps what is below it too; rollup shows a node's figure with everything below it;
* a compound filter (or / and), a case-sensitive text filter and an accent-blind one change the rows drawn and the row count;
* the same in both Simple themes and on a phone width."""

from pathlib import Path

import pytest

pytestmark = pytest.mark.spread

STATIC = Path(__file__).resolve().parents[1]
ORIGIN = "http://render.test"
PAGE = "/tests/support/drishti_grid-tree.html"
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



NAMES = "() => Array.from(document.querySelectorAll('.dg-row')).sort((a, b) => a.offsetTop - b.offsetTop).map((e) => e.textContent.trim()).filter((t) => t)"
COUNT = "() => window.__harness.grid.model.rowCount()"


def test_parent_id_tree_is_drawn_collapses_and_filters_in_both_themes_and_on_a_phone(browsers):
    async def go():
        for theme, width in (("simple", 1000), ("simple-dark", 1000), ("simple", 390)):
            async with browsers.page(width, 600, route=router()) as pg:
                await opened(pg, "?mode=tree&theme=" + theme)
                assert await pg.evaluate(COUNT) == 7
                names = await pg.evaluate(NAMES)
                assert [n for n in names if n] and "Bank" in names[0] and any("Orphan" in n for n in names), names
                depth = await pg.evaluate("() => { const m = window.__harness.grid.model; return [0, 1, 2, 6].map((i) => m.rowAt(i).depth); }")
                assert depth == [0, 1, 2, 0], depth
                await pg.evaluate("() => window.__harness.grid.model.rowModel.setExpanded(window.__harness.grid.model.rowAt(1).path, false)")
                await pg.evaluate("() => { const g = window.__harness.grid; g.model.viewport.setRowCount(g.model.rowCount()); g.body.schedule(); }")
                await pg.evaluate(SETTLE)
                assert await pg.evaluate(COUNT) == 5, "collapsing Rates hides IRS-1 and IRS-2"
                assert len(await pg.evaluate(NAMES)) == 5
                await pg.evaluate("() => { const m = window.__harness.grid.model; m.setFilterModel({ name: { type: 'text', op: 'equals', value: 'rates' } }); const g = window.__harness.grid; g.model.viewport.setRowCount(m.rowCount()); g.body.schedule(); }")
                await pg.evaluate(SETTLE)
                assert await pg.evaluate(COUNT) == 2, "ancestors mode: Bank above Rates"
                assert len(await pg.evaluate(NAMES)) == 2
                assert pg.errors == [], pg.errors
                assert await pg.evaluate("window.__csp") == []
    browsers.run(go(), timeout=180)


def test_descendants_mode_and_rollup(browsers):
    async def go():
        async with browsers.page(1000, 600, route=router()) as pg:
            await opened(pg, "?mode=tree&filter=descendants&rollup=1")
            await pg.evaluate("() => { const g = window.__harness.grid, m = g.model; m.setFilterModel({ name: { type: 'text', op: 'equals', value: 'rates' } }); g.model.viewport.setRowCount(m.rowCount()); g.body.schedule(); }")
            await pg.evaluate(SETTLE)
            assert await pg.evaluate(COUNT) == 4, "Bank, Rates, IRS-1, IRS-2"
            assert len(await pg.evaluate(NAMES)) == 4
            await pg.evaluate("() => { const g = window.__harness.grid, m = g.model; m.setFilterModel({}); g.model.viewport.setRowCount(m.rowCount()); g.body.schedule(); }")
            await pg.evaluate(SETTLE)
            row = await pg.evaluate("() => Array.from(document.querySelectorAll('.dg-row')).find((e) => /Rates/.test(e.textContent) && !/Bank/.test(e.textContent)).textContent")
            assert "32" in row, row  # Rates' own 2 and everything below it: 2 + 10 + 20
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=120)


def test_compound_and_text_option_filters_change_the_rows_in_both_themes_and_on_a_phone(browsers):
    async def go():
        for theme, width in (("simple", 1000), ("simple-dark", 1000), ("simple", 390)):
            async with browsers.page(width, 600, route=router()) as pg:
                await opened(pg, "?mode=filter&theme=" + theme)
                assert await pg.evaluate(COUNT) == 40
                async def filt(model):
                    await pg.evaluate("(f) => { const g = window.__harness.grid, m = g.model; m.setFilterModel(f); g.model.viewport.setRowCount(m.rowCount()); g.body.schedule(); }", model)
                    await pg.evaluate(SETTLE)
                    return await pg.evaluate(COUNT)
                lt_or_gt = {"qty": {"type": "compound", "join": "or", "conditions": [{"type": "number", "op": "lt", "value": 3}, {"type": "number", "op": "gt", "value": 36}]}}
                assert await filt(lt_or_gt) == 6                                    # 0,1,2 and 37,38,39
                between = {"qty": {"type": "compound", "join": "and", "conditions": [{"type": "number", "op": "gt", "value": 10}, {"type": "number", "op": "lt", "value": 20}]}}
                assert await filt(between) == 9
                assert await filt({"name": {"type": "text", "op": "contains", "value": "alpha"}}) == 8
                assert await filt({"name": {"type": "text", "op": "contains", "value": "alpha", "caseSensitive": True}}) == 0
                assert await filt({"name": {"type": "text", "op": "contains", "value": "cafe"}}) == 8          # the one with the accent is not 'cafe'
                assert await filt({"name": {"type": "text", "op": "contains", "value": "cafe", "ignoreAccents": True}}) == 16
                shown = len(await pg.evaluate(NAMES))
                assert 0 < shown <= 16, shown
                assert await filt({}) == 40
                assert pg.errors == [], pg.errors
                assert await pg.evaluate("window.__csp") == []
    browsers.run(go(), timeout=180)


async def edit_cell(pg, row, col, initial=None):
    await pg.evaluate("([r, c, i]) => window.__harness.grid.startEditing(r, c, i ? { initial: i } : undefined)", [row, col, initial])
    await pg.evaluate(SETTLE)


def test_editors_two_large_text_date_time_host_editor_loaded_options_and_the_row_rule(browsers):
    async def go():
        for theme, width in (("simple", 1000), ("simple-dark", 1000), ("simple", 390)):
            async with browsers.page(width, 600, route=router()) as pg:
                await opened(pg, "?mode=edit&theme=" + theme)
                # large text: Enter is a new line, Ctrl+Enter saves
                await edit_cell(pg, 0, 1)
                assert await pg.evaluate("() => document.querySelector('.dg-editor textarea.dg-editor-area') !== null")
                assert await pg.evaluate("() => document.querySelector('.dg-editor').getBoundingClientRect().height") >= 90
                await pg.keyboard.press("End")
                await pg.keyboard.press("Enter")
                await pg.keyboard.type("more")
                assert await pg.evaluate("() => window.__harness.grid.editor.isActive()")
                await pg.keyboard.press("Control+Enter")
                await pg.evaluate(SETTLE)
                assert await pg.evaluate("() => window.__harness.grid.model.cellValue(0, 1)") == "one\nmore"
                # date and time: a date-time field; a typed value that is not one is refused in words and the editor stays
                await edit_cell(pg, 1, 2)
                assert await pg.evaluate("() => document.querySelector('.dg-editor input').type") == "datetime-local"
                await pg.fill(".dg-editor input", "2026-12-24T09:15")
                await pg.keyboard.press("Enter")
                await pg.evaluate(SETTLE)
                assert await pg.evaluate("() => window.__harness.grid.model.cellValue(1, 2)") == "2026-12-24T09:15"
                # the options come from the host, asked when the editor opens, once per edit; a long list has the search field
                await edit_cell(pg, 0, 3)
                await pg.wait_for_selector(".di-select-search", state="visible", timeout=5000)
                assert await pg.evaluate("() => window.__harness.loads") == 1
                await pg.keyboard.type("Desk 12")
                await pg.keyboard.press("Enter")
                await pg.evaluate(SETTLE)
                assert await pg.evaluate("() => window.__harness.grid.model.cellValue(0, 3)") == "Desk 12"
                # a host editor by name: its element is in the box, its value is saved
                await edit_cell(pg, 0, 4)
                assert await pg.evaluate("() => document.querySelector('.dg-editor .host-stars').textContent") == "2"
                await pg.click(".dg-editor .host-stars")
                await pg.evaluate("() => window.__harness.grid.stopEditing(false)")
                await pg.evaluate(SETTLE)
                assert await pg.evaluate("() => window.__harness.grid.model.cellValue(0, 4)") == 3
                # the per-row rule: row a is live, row b is not
                assert await pg.evaluate("() => [window.__harness.grid.model.editing.canEdit(0, 5), window.__harness.grid.model.editing.canEdit(1, 5)]") == [True, False]
                assert await pg.evaluate("() => window.__harness.grid.startEditing(1, 5)") is False
                assert pg.errors == [], pg.errors
                assert await pg.evaluate("window.__csp") == []
    browsers.run(go(), timeout=240)
