# Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>. All rights reserved.
# Drishti Elements. Proprietary: see the LICENSE file at the root of this repository.
"""Grid parity E11 in a real browser: the pivot of a columnar table run in the data worker (the same answer as the page thread's), a heading's click
ordering the rows by that column of the pivot, and the column totals before their members; in both Simple themes and at a phone width."""
import pytest

from test_elements_grid_browser import ORIGIN, opened, route, settle

pytestmark = pytest.mark.spread

MOUNT = """(o) => {
  let s = 20261212;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const D = ['Rates', 'Credit', 'FX', 'Equities', 'Commodities'], C = ['USD', 'EUR', 'JPY'];
  const rows = Array.from({ length: o.n }, (_, i) => ({ id: 'r' + i, desk: D[Math.floor(rnd() * 5)], ccy: C[Math.floor(rnd() * 3)], qty: Math.floor(rnd() * 20) }));
  const el = document.createElement('drishti-grid'); el.id = 'pv'; el.style.height = '360px'; el.style.width = (o.width - 20) + 'px'; document.body.prepend(el);
  document.documentElement.setAttribute('data-theme', o.theme);
  window.rowsForPage = rows;
  el.options = { layout: 'wells', density: 'compact', rowModel: 'columnar', worker: o.worker, getRowId: (r) => r.id, rows: rows,
    columns: [{ field: 'desk' }, { field: 'ccy' }, { field: 'qty', type: 'number' }] };
  return true;
}"""
M = "document.getElementById('pv').grid.model"
START = """async () => {
  const m = %s;
  m.wells.drop('desk', 'rows'); m.wells.drop('ccy', 'columns'); m.wells.drop('qty', 'values');
  await m.setPivotMode(true);
  return m.answer.rows.length;
}""" % M


async def mount(pg, n, width, theme, worker):
    await opened(pg)
    for lib in ("data-core", "grid-columnar"):
        await pg.add_script_tag(url=ORIGIN + "/elements/drishti-%s/drishti_%s.js" % (lib, lib.replace("-", "_")))
    await pg.evaluate(MOUNT, {"n": n, "width": width, "theme": theme, "worker": worker})
    await pg.wait_for_function("() => document.querySelectorAll('#pv .dg-row').length >= 3")
    await settle(pg)


def test_a_large_table_is_pivoted_in_the_data_worker_with_the_page_thread_answer(browsers):
    async def go():
        async with browsers.page(1200, 800, route=route) as pg:
            await mount(pg, 120000, 1200, "simple", None)
            assert await pg.evaluate("() => !!(%s).rowModel.dataWorker()" % M), "120,000 rows: the data worker is in use"
            await pg.evaluate("() => { const dw = (%s).rowModel.engine.dw, run = dw.run.bind(dw); window.ran = []; dw.run = (op, k, p) => { window.ran.push(op); return run(op, k, p); }; }" % M)
            rows = await pg.evaluate(START)
            assert rows > 3
            await pg.wait_for_function("() => document.querySelectorAll('#pv .dg-row').length >= 3")
            assert await pg.evaluate("() => window.ran") == ["pivot"], "the pivot was asked of the worker"
            same = await pg.evaluate("""async () => {
              const m = %s, G = window.Drishti.elements.grid_model;
              const page = G.createGridModel({ columns: [{ field: 'desk' }, { field: 'ccy' }, { field: 'qty', type: 'number' }], rows: window.rowsForPage, getRowId: (r) => r.id });
              page.wells.drop('desk', 'rows'); page.wells.drop('ccy', 'columns'); page.wells.drop('qty', 'values');
              await page.setPivotMode(true);
              return JSON.stringify(m.answer.cells) === JSON.stringify(page.answer.cells) && JSON.stringify(m.answer.rows) === JSON.stringify(page.answer.rows);
            }""" % M)
            assert same, "the worker's answer equals the client model's"
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=240)


def test_a_heading_click_orders_the_rows_by_that_column_and_totals_go_before(browsers):
    async def go():
        for theme, width in (("simple", 1000), ("simple-dark", 1000), ("simple", 390)):
            async with browsers.page(width, 800, route=route) as pg:
                await mount(pg, 3000, width, theme, True)
                await pg.evaluate(START)
                await pg.wait_for_function("() => document.querySelectorAll('#pv .dg-row').length >= 3")
                await settle(pg)
                col = await pg.evaluate("() => { const c = (%s).shownColumns().find((x) => x.colKey && x.kind !== 'grand' && x.headerPath[0] === 'EUR'); return c.id; }" % M)
                await pg.evaluate("(id) => { const g = document.getElementById('pv').grid; const i = g.model.shownColumns().findIndex((c) => c.id === id); g.sortColumn(i); g.sortColumn(i); }", col)
                await pg.wait_for_function("() => (%s).pivotExtra.sort.desk && (%s).pivotExtra.sort.desk.column && !(%s).pivotExtra.sort.desk.desc" % (M, M, M))
                await pg.wait_for_function("""() => { const m = %s, a = m.answer, c = m.pivotExtra.sort.desk.column;
                  const v = a.rows.filter((r) => r.kind === 'node').map((r) => a.cells[r.key + '|' + c].values[a.measures[0].label]);
                  return v.length === 5 && v.every((x, i) => i === 0 || v[i - 1] <= x); }""" % M)
                order = await pg.evaluate("""() => { const m = %s, a = m.answer, c = Object.values(m.pivotExtra.sort)[0].column;
                  return { desc: Object.values(m.pivotExtra.sort)[0].desc, v: a.rows.filter((r) => r.kind === 'node').map((r) => a.cells[r.key + '|' + c].values[a.measures[0].label]) }; }""" % M)
                v = order["v"]
                assert len(v) == 5 and v == sorted(v, reverse=order["desc"]), order
                await pg.evaluate("() => document.getElementById('pv').grid.panelSwitch('colbefore', true)")
                await pg.wait_for_function("() => (%s).answer.columns[0].kind === 'grand'" % M)
                first = await pg.evaluate("() => (%s).shownColumns()[1].headerPath.join(' ')" % M)
                assert first.startswith("Grand total"), first
                assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=240)
