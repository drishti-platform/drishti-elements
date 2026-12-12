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
# See the LICENSE file in the root of this repository.
"""Field parameters (mock-up 4 option A: the page parameter bar) in a real browser, under the strict CSP. The bar IS the page's controls row: Measure (segmented), Axis
(dropdown) and Sort (toggle). A pick asks the host's bind with every ctl.<id> value; the server's answer names the chosen field in the chart's and the table's wells, so ONE
choice redraws every visual that reads the parameter, and only those. The reader's choice is said in the status line, the bar wraps on a phone, and nothing is added up here."""
import pytest

from test_views_browser import ORIGIN, PAGE, READY, frame, router

pytestmark = pytest.mark.spread

MAKE = """
window.__make = (ctl) => {
  const D = { Rates: { desk: 'Rates', region: 'AMER', ccy: 'USD', PnL: 420, Delta: 90, VaR: 210 }, Credit: { desk: 'Credit', region: 'EMEA', ccy: 'EUR', PnL: -130, Delta: 40, VaR: 180 },
    FX: { desk: 'FX', region: 'APAC', ccy: 'JPY', PnL: 260, Delta: -20, VaR: 120 } };
  const measure = ctl.measure || 'PnL', axis = ctl.axis || 'desk', down = ctl.sort === 'by-measure';
  let rows = Object.values(D);
  if (down) { rows = rows.slice().sort((a, b) => b[measure] - a[measure]); }
  const fields = [{ name: 'desk', type: 'string', label: 'Desk' }, { name: 'region', type: 'string', label: 'Region' }, { name: 'ccy', type: 'string', label: 'Currency' },
    { name: 'PnL', type: 'number', label: 'PnL' }, { name: 'Delta', type: 'number', label: 'Delta' }, { name: 'VaR', type: 'number', label: 'VaR' }];
  const opt = (v, l) => ({ value: v, label: l || v });
  return { contract: '1.7', ref: { kind: 'desk', id: 'ALL' }, title: { pill: 'Desk', id: 'ALL', with: null }, strip: [], keys: [], provenance: { generation: 1 }, timings: {},
    datasets: { t: { key: ['desk'], fields: fields, values: rows.map((r) => fields.map((f) => r[f.name])) } },
    panels: [{ id: 'chart', kind: 'chart', title: measure + ' by ' + axis, span: 6, height: 10, data: { dataset: 't', type: 'bar', x: axis, y: [{ field: measure }] } },
      { id: 'table', kind: 'grid', title: 'Same parameters drive the table', span: 6, height: 10, data: { dataset: 't', columns: [{ field: axis }, { field: measure }] } },
      { id: 'fixed', kind: 'kv', title: 'Fixed', span: 12, data: { fields: [{ label: 'As of', text: '2026-12-12' }] } }],
    controls: [{ id: 'measure', kind: 'segmented', label: 'Measure', options: [opt('PnL'), opt('Delta'), opt('VaR')], value: measure, reads: ['chart', 'table'] },
      { id: 'axis', kind: 'dropdown', label: 'Axis', required: true, options: [opt('desk', 'Desk'), opt('region', 'Region'), opt('ccy', 'Currency')], value: axis, reads: ['chart', 'table'] },
      { id: 'sort', kind: 'toggle', label: 'Sort', options: [opt('as-is', 'as is'), opt('by-measure', 'by measure')], value: ctl.sort || 'as-is', reads: ['chart', 'table'] }] };
};
"""

PAINT = MAKE + """
window.__paint = async () => {
  const H = window.__harness, w = window.__w = { binds: [], changes: [] };
  const host = { bind: (req) => { w.binds.push(req); return window.__make(req.controls || {}); } };
  await H.paint(window.__make({}), { host: host, complete: true });
  H.handle.on('control-change', (e) => w.changes.push(e.detail));
  await H.handle.controls.ready;
  return true;
};
"""
R = "document.getElementById('hx-view').shadowRoot"
SERIES = ("(() => { const R = " + R + "; const el = R.querySelector('[data-panel=chart] :is(.dc-canvas, .dv-report-chart)'); if (!el || !window.echarts.getInstanceByDom(el)) { return { vals: [] }; }"
          " const o = window.echarts.getInstanceByDom(el).getOption();"
          " return { name: o.series[0].name, cats: (o.xAxis[0].data || o.yAxis[0].data), vals: o.series[0].data.map((d) => (d && d.value !== undefined ? d.value : d)),"
          " title: R.querySelector('[data-panel=chart] .dv-panel-h, [data-panel=chart] h2, [data-panel=chart] h3').textContent, status: R.querySelector('.dv-ctl-status').textContent,"
          " bar: [...R.querySelectorAll('.dv-ctl-bar [data-ctl]')].map((c) => c.getAttribute('data-ctl')), fixed: R.querySelector('[data-panel=fixed]').textContent }; })()")


def test_one_choice_redraws_every_visual_that_reads_the_parameter_through_the_bind(browsers):
    async def go():
        async with browsers.page(1280, 900, route=router()) as pg:
            await pg.goto(ORIGIN + PAGE + "?view=V001")
            await pg.wait_for_function(READY, timeout=30000)
            await pg.evaluate("() => { " + PAINT + " }")
            await pg.evaluate("() => window.__paint()")
            await frame(pg)
            await pg.wait_for_function("() => " + SERIES + ".vals.length === 3", timeout=30000)
            s = await pg.evaluate(SERIES)
            assert s["bar"] == ["measure", "axis", "sort"]                       # the bar IS the controls row (no second bar)
            assert s["cats"] == ["Rates", "Credit", "FX"] and s["vals"] == [420, -130, 260] and "PnL by desk" in s["title"]
            await pg.evaluate("() => " + R + ".querySelector('[data-ctl=measure] button:nth-of-type(3)').click()")        # Measure: VaR
            await pg.wait_for_function("() => window.__w.binds.length === 1", timeout=10000)
            assert await pg.evaluate("window.__w.binds[0].params") == {"ctl.measure": "VaR"}                 # the values the reader set
            await pg.wait_for_function("() => " + SERIES + ".vals[0] === 210", timeout=10000)
            s = await pg.evaluate(SERIES)
            assert s["vals"] == [210, 180, 120] and "VaR by desk" in s["title"] and s["fixed"].count("2026-12-12") == 1
            assert "Measure" in s["status"] or "VaR" in s["status"]               # the choice is said, for a screen reader
            await pg.evaluate("() => { const i = " + R + ".querySelector('[data-ctl=sort] button'); i.click(); }")           # Sort: by measure (the switch)
            await pg.wait_for_function("() => window.__w.binds.length === 2", timeout=10000)
            assert await pg.evaluate("window.__w.binds[1].params") == {"ctl.measure": "VaR", "ctl.sort": "by-measure"}
            await pg.wait_for_function("() => " + SERIES + ".vals[0] === 210 && " + SERIES + ".cats[0] === 'Rates'", timeout=10000)
            tbl = await pg.evaluate("() => [...(" + R + ").querySelectorAll('[data-panel=table] .dg-row')].map((r) => r.textContent)")
            assert len(tbl) == 3 and "420" not in "".join(tbl)                     # the table follows the same choice (VaR, by measure)
            assert [c["control"] for c in await pg.evaluate("window.__w.changes")][:2] == ["measure", "sort"]
            assert pg.errors == [], pg.errors
            assert await pg.evaluate("window.__csp") == []
    browsers.run(go(), timeout=180)


def test_the_bar_wraps_on_a_phone_and_keeps_every_parameter_reachable(browsers):
    async def go():
        async with browsers.page(390, 800, route=router()) as pg:
            await pg.goto(ORIGIN + PAGE + "?view=V001")
            await pg.wait_for_function(READY, timeout=30000)
            await pg.evaluate("() => { " + PAINT + " }")
            await pg.evaluate("() => window.__paint()")
            await frame(pg)
            box = await pg.evaluate("() => { const b = " + R + ".querySelector('.dv-ctl-bar'); const r = b.getBoundingClientRect(); return { w: r.width, sw: b.scrollWidth, vw: innerWidth, "
                                    "n: [...b.querySelectorAll('[data-ctl]')].map((c) => c.getBoundingClientRect().right <= innerWidth + 1) }; }")
            assert box["sw"] <= box["vw"] + 1 and all(box["n"])                       # wrapped: nothing runs off the screen
    browsers.run(go(), timeout=180)
