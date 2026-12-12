# Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>. All rights reserved.
# Drishti Elements. Proprietary: see the LICENSE file at the root of this repository.
"""Cell formulas and calculated columns (grid parity E39) in a real browser: a calculated column shows its figure (and is not editable), an error is a value in
the cell, a cell formula shows its figure and opens in the editor as its text, a change of a supplied value moves the figures that read it; in both Simple
themes and at a phone width."""
import pytest

from test_elements_grid_browser import opened, route, settle

pytestmark = pytest.mark.spread

MOUNT = """async (o) => {
  const rows = [{ ID: 'T1', NOTIONAL: 1000000, RATE: 20, ADJ: '=NOTIONAL / 1000' }, { ID: 'T2', NOTIONAL: 3000000, RATE: 0, ADJ: '=ADJ@T1 + 1' }, { ID: 'T3', NOTIONAL: 500000, RATE: 5, ADJ: 'n/a' }];
  const el = document.createElement('drishti-grid'); el.id = 'fx'; el.style.height = '260px'; el.style.width = (o.width - 20) + 'px'; document.body.prepend(el);
  document.documentElement.setAttribute('data-theme', o.theme);
  el.options = { layout: 'terminal', density: 'compact', getRowId: (r) => r.ID, rows: rows, cellFormulas: true,
    columns: [{ field: 'ID' }, { field: 'NOTIONAL', type: 'number' }, { field: 'RATE', type: 'number', editable: true }, { field: 'ADJ', editable: true },
      { field: 'COST', header: 'Cost', formula: 'NOTIONAL * RATE / 10000', format: 'amount0' }, { field: 'PER', header: 'Per rate', formula: 'NOTIONAL / RATE' }] };
  await el.grid.model.formulaAsk;
  return true;
}"""
G = "document.getElementById('fx').grid"
TEXT = "([r, c]) => (%s).model.cellText(r, c)" % G


async def mount(pg, width, theme):
    await opened(pg)
    assert await pg.evaluate(MOUNT, {"width": width, "theme": theme})
    await pg.wait_for_function("() => document.querySelectorAll('#fx .dg-row').length >= 3")
    await settle(pg)


def test_calculated_columns_and_cell_formulas_show_figures_and_errors(browsers):
    async def go():
        for theme, width in (("simple", 1000), ("simple-dark", 1000), ("simple", 390)):
            async with browsers.page(width, 800, route=route) as pg:
                await mount(pg, width, theme)
                assert await pg.evaluate(TEXT, [0, 4]) == "2,000"                       # 1,000,000 * 20 / 10000
                assert await pg.evaluate(TEXT, [1, 5]) == "#DIV/0!"                      # an error is a value in its cell
                assert await pg.evaluate(TEXT, [0, 3]) == "1000" or await pg.evaluate(TEXT, [0, 3]) == "1,000"
                assert await pg.evaluate(TEXT, [1, 3]) in ("1001", "1,001")           # another row by its id
                assert await pg.evaluate(TEXT, [2, 3]) == "n/a"
                shown = await pg.evaluate("() => Array.from(document.querySelectorAll('#fx .dg-row')).slice(0, 3).map((r) => r.textContent)")
                assert "#DIV/0!" in shown[1] and "2,000" in shown[0], shown
                # the calculated column cannot be edited; the formula cell opens as its text
                assert await pg.evaluate("() => (%s).model.editing.canEdit(0, 4)" % G) is False
                started = await pg.evaluate("() => (%s).editor.start(0, 3)" % G)
                assert started, "the formula cell opens in the editor"
                await pg.wait_for_selector("#fx .dg-editor input, #fx .dg-editor textarea", timeout=10000)
                text = await pg.evaluate("() => { return document.querySelector('#fx .dg-editor input, #fx .dg-editor textarea').value; }")
                assert text == "=NOTIONAL / 1000", text
                await pg.keyboard.press("Escape")
                # a change of a supplied value moves the figures that read it
                await pg.evaluate("() => { (%s).model.rowModel.rowAt(0).row.RATE = 30; (%s).refresh(); }" % (G, G))
                await settle(pg)
                assert await pg.evaluate(TEXT, [0, 4]) == "3,000"
                assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=240)
