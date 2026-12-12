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
"""select: multi and bulk actions (contract 1.4), the painter's half, in a real browser: a table gets a checkbox column and a "select all
loaded" box, a bulk bar above the panel counts the rows selected and lists the actions marked bulk; running one sends the keys through the
host's run hook (once, one confirm); a grid on a dataset uses the grid's own selection; a past view shows no checkboxes and no bar; a
rebind that drops rows drops their selection; the whole of it is reachable by keyboard."""
import pytest

from test_views_browser import ROOT, ev, frame
from test_views_datasets_browser import run_with, view, dataset, trades

pytestmark = pytest.mark.spread

ROWS = [{"cells": [{"text": n}, {"text": str(i)}], "highlight": False, "path": n} for i, n in enumerate(["A", "B", "C", "D", "E"])]
ACTIONS = [{"id": "approve", "label": "Approve", "bulk": True, "effects": [{"do": "host", "action": "order.approve"}]},
           {"id": "one", "label": "One", "effects": [{"do": "host", "action": "order.one"}]},
           {"id": "drop", "label": "Drop", "bulk": True, "confirm": "Drop these?", "effects": [{"do": "host", "action": "order.drop"}]}]


def vm(rows=ROWS):
    v = view([{"id": "t", "kind": "table", "title": "Orders", "select": "multi", "actions": ACTIONS, "data": {"columns": ["Name", "Qty"], "numeric": [False, True], "rows": rows}}], {})
    del v["datasets"]
    v["contract"] = "1.4"
    return v


PAINT = """async (v) => { const C = window.Drishti.elements.kernel, H = window.__harness; window.__bus = C.createBus(); window.__runs = [];
  await H.paint(v, { asOf: window.__bus, host: { allowed: () => true, run: (e, where) => window.__runs.push({ action: e.action, keys: where.keys || null }) } }); }"""


def test_a_table_selects_several_rows_and_a_bulk_action_sends_the_keys(browsers):
    async def body(pg):
        await pg.evaluate(PAINT, vm())
        await pg.wait_for_selector("[data-panel=t] input[data-select-row]", timeout=30000)
        await frame(pg)
        got = await ev(pg, """{ boxes: R.querySelectorAll('[data-panel=t] tbody input[data-select-row]').length, all: !!R.querySelector('[data-panel=t] thead [data-select-all]'),
          bar: [...R.querySelectorAll('[data-panel=t] .dv-bulk button')].map((b) => [b.textContent, b.disabled]), count: R.querySelector('.dv-bulk-n').textContent,
          head: [...R.querySelectorAll('[data-panel=t] .dv-panel-acts button')].map((b) => b.textContent) }""")
        assert got["boxes"] == 5 and got["all"] is True
        assert got["bar"] == [["Approve", True], ["Drop", True]]            # nothing selected: the bulk actions wait
        assert got["count"] == "0 selected" and got["head"] == ["One"]       # a bulk action is in the bar, not the header
        for k in ("A", "C", "E"):
            await pg.locator("[data-panel=t] input[data-select-row=" + k + "]").check()
        assert await pg.locator(".dv-bulk-n").inner_text() == "3 selected"
        assert await pg.locator("[data-panel=t] .dv-bulk [data-action=approve]").is_enabled()
        await pg.locator("[data-panel=t] .dv-bulk [data-action=approve]").click()
        await pg.wait_for_function("() => window.__runs.length === 1", timeout=10000)
        assert await pg.evaluate("window.__runs[0]") == {"action": "order.approve", "keys": ["A", "C", "E"]}
        await pg.locator("[data-panel=t] .dv-bulk [data-action=drop]").click()                  # confirm: asked once for the set
        await pg.wait_for_selector(".dv-ask [data-ask=yes]")
        assert await pg.evaluate("window.__runs.length") == 1
        await pg.locator(".dv-ask [data-ask=yes]").click()
        await pg.wait_for_function("() => window.__runs.length === 2", timeout=10000)
        assert await pg.evaluate("window.__runs[1].keys") == ["A", "C", "E"]
        # select all loaded, then none
        await pg.locator("[data-panel=t] [data-select-all]").check()
        assert await pg.locator(".dv-bulk-n").inner_text() == "5 selected"
        await pg.locator("[data-panel=t] [data-select-all]").uncheck()
        assert await pg.locator(".dv-bulk-n").inner_text() == "0 selected"
        assert await pg.locator("[data-panel=t] .dv-bulk [data-action=approve]").is_disabled()
        # keyboard: Space ticks the focused box
        await pg.locator("[data-panel=t] input[data-select-row=B]").focus()
        await pg.keyboard.press("Space")
        assert await pg.locator(".dv-bulk-n").inner_text() == "1 selected"
        # touch size: every hit area is at least 44 px under a coarse pointer (28 px otherwise, the row height of a dense table)
        box = await pg.locator("[data-panel=t] tbody .dv-sel-hit").first.bounding_box()
        assert box["width"] >= 28 and box["height"] >= 28
        # a rebind that drops rows drops their selection
        await pg.evaluate("""() => { const H = window.__harness, p = JSON.parse(JSON.stringify(H.handle.viewModel.panels[0])); p.data.rows = p.data.rows.filter((r) => r.path !== 'B');
          H.handle.patch({ seq: 1, patches: [{ op: 'panel', panel: p }] }); }""")
        await frame(pg)
        assert await pg.locator(".dv-bulk-n").inner_text() == "0 selected"
        # a past view: no checkboxes, no bar
        await pg.evaluate("() => window.__bus.emit('asof.changed', { value: { date: '2026-11-27' }, live: False, historical: true, actionsDisabled: true })".replace("False", "false"))
        await frame(pg)
        assert await pg.locator("[data-panel=t] input[type=checkbox]").count() == 0
        assert await pg.locator("[data-panel=t] .dv-bulk").is_hidden()
        await pg.evaluate("() => window.__bus.emit('asof.changed', { value: 'live', live: true, historical: false, actionsDisabled: false })")
        await frame(pg)
        assert await pg.locator("[data-panel=t] input[data-select-row]").count() == 4
    run_with(browsers, body)


def test_a_grid_uses_its_own_selection_and_a_bulk_action_sends_those_keys(browsers):
    rows = trades(40)
    v = view([{"id": "g", "kind": "grid", "title": "Trades", "select": "multi", "actions": ACTIONS[:1], "data": {"dataset": "trades", "columns": [{"field": "id"}, {"field": "desk"}]}}], {"trades": dataset(rows)})
    v["contract"] = "1.4"

    async def body(pg):
        await pg.evaluate(PAINT, v)
        await pg.wait_for_selector("[data-panel=g] .dv-bulk-n", timeout=30000)
        await pg.wait_for_function("() => " + ROOT + ".querySelector('[data-panel=g] [role=row]')", timeout=30000)
        await frame(pg)
        n = await pg.evaluate("""() => { const R = %s, boxes = R.querySelectorAll('[data-panel=g] input[type=checkbox]'); return boxes.length; }""" % ROOT)
        assert n >= 2                                                                 # the grid's own row checkboxes (and its select-all)
        await pg.evaluate("""() => { const R = %s, boxes = [...R.querySelectorAll('[data-panel=g] input.dg-check[data-r]:not([data-all])')].slice(0, 3); boxes.forEach((b) => b.click()); }""" % ROOT)
        await frame(pg)
        assert await pg.locator(".dv-bulk-n").inner_text() == "3 selected"
        await pg.locator("[data-panel=g] .dv-bulk [data-action=approve]").click()
        await pg.wait_for_function("() => window.__runs.length === 1", timeout=10000)
        keys = await pg.evaluate("window.__runs[0].keys")
        assert len(keys) == 3 and len(set(keys)) == 3
    run_with(browsers, body)
