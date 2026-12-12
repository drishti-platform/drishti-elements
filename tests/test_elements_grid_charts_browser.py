# Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>. All rights reserved.
# Drishti Elements. Proprietary: see the LICENSE file at the root of this repository.
"""Grid parity E30 and E31 in a real browser: a chart docked beside or under the grid, a range chart that follows the last range with its settings pane,
a pivot chart whose mark filters the grid (and a second click, or Escape, takes the filter away), the chart's image; in both Simple themes and at a phone
width, where the dock puts the chart under the grid."""
import pytest

from test_elements_grid_browser import ORIGIN, opened, route, settle

pytestmark = pytest.mark.spread

MOUNT = """async (o) => {
  const D = ['Rates', 'Credit', 'FX', 'Equities'], C = ['USD', 'EUR', 'JPY'];
  const rows = Array.from({ length: 240 }, (_, i) => ({ id: 'r' + i, desk: D[i % 4], ccy: C[i % 3], qty: (i * 7) % 23, price: (i % 9) * 1.25 }));
  const el = document.createElement('drishti-grid'); el.id = 'gc'; el.style.height = '320px'; el.style.width = '100%'; document.body.prepend(el);
  document.documentElement.setAttribute('data-theme', o.theme);
  el.options = { layout: 'wells', density: 'compact', getRowId: (r) => r.id, rows: rows, charts: { dock: 'right', crossFilter: true },
    columns: [{ field: 'desk' }, { field: 'ccy' }, { field: 'qty', type: 'number' }, { field: 'price', type: 'number' }] };
  for (let i = 0; i < 100 && !el.grid.charts; i++) { await new Promise((r) => setTimeout(r, 30)); }
  return !!el.grid.charts;
}"""
G = "document.getElementById('gc').grid"


async def mount(pg, width, theme):
    await opened(pg)
    for src in ("/vendor/echarts/echarts.min.js", "/elements/drishti-grid-charts/drishti_grid_charts.js"):
        await pg.add_script_tag(url=ORIGIN + src)
    for css in ("/elements/drishti-chart-core/drishti_chart-head.css", "/elements/drishti-chart-core/drishti_chart-tail.css", "/elements/drishti-grid-charts/drishti_grid-charts.css"):
        await pg.add_style_tag(url=ORIGIN + css)
    assert await pg.evaluate(MOUNT, {"theme": theme}), "the charts part is attached by the option"
    await pg.wait_for_function("() => document.querySelectorAll('#gc .dg-row').length >= 3")
    await settle(pg)


def test_a_range_chart_follows_the_range_and_has_a_settings_pane(browsers):
    async def go():
        for theme, width in (("simple", 1100), ("simple-dark", 1100), ("simple", 390)):
            async with browsers.page(width, 800, route=route) as pg:
                await mount(pg, width, theme)
                await pg.evaluate("() => { const m = (%s).model; m.selection.startRange(0, 0); m.selection.extendRange(5, 3); (%s).charts.open('range'); }" % (G, G))
                await pg.wait_for_selector(".dgc-panel .dc canvas, .dgc-panel .dc svg", timeout=20000)
                assert await pg.locator(".dgc-panel").is_visible()
                first = await pg.evaluate("() => (%s).charts.chart.rows.length" % G)
                assert first == 6, first
                box = await pg.evaluate("() => { const a = document.querySelector('.dgc-grid').getBoundingClientRect(), b = document.querySelector('.dgc-panel').getBoundingClientRect(); return {gl: a.left, gr: a.right, gt: a.top, gb: a.bottom, pl: b.left, pt: b.top, pw: b.width}; }")
                if width > 640:
                    assert box["pl"] >= box["gr"] - 1 and abs(box["pt"] - box["gt"]) < 4, box          # beside the grid
                else:
                    assert box["pt"] >= box["gb"] - 1, box                                              # a phone: under it
                await pg.evaluate("() => (%s).model.selection.extendRange(11, 3)" % G)
                await pg.wait_for_function("() => (%s).charts.chart.rows.length === 12" % G)       # linked to the range
                await pg.select_option(".dgc-panel select[aria-label='Kind']", "line")
                await pg.wait_for_function("() => (%s).charts.chart.spec.kind === 'line'" % G)
                await pg.locator(".dgc-panel input[aria-label='price']").uncheck()
                await pg.wait_for_function("() => (%s).charts.chart.spec.series.length === 1" % G)
                snap = await pg.evaluate("() => { const s = (%s).charts.image('png'); return [s.type, s.data.slice(0, 22)]; }" % G)
                assert snap == ["image/png", "data:image/png;base64,"], snap
                await pg.evaluate("() => (%s).charts.dockAt('bottom')" % G)
                assert await pg.evaluate("() => document.querySelector('.dgc-dock').getAttribute('data-dock')") == "bottom"
                await pg.locator(".dgc-btn[data-act=close]").click()
                assert await pg.locator(".dgc-panel").is_hidden()
                assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=240)


def test_a_pivot_chart_mark_filters_the_grid_and_escape_clears_it(browsers):
    async def go():
        for theme, width in (("simple", 1100), ("simple-dark", 1100), ("simple", 390)):
            async with browsers.page(width, 800, route=route) as pg:
                await mount(pg, width, theme)
                await pg.evaluate("""async () => { const g = %s, m = g.model; m.wells.drop('desk', 'rows'); m.wells.drop('ccy', 'columns'); m.wells.drop('qty', 'values'); await m.setPivotMode(true); await g.charts.open('pivot'); }""" % G)
                await pg.wait_for_selector(".dgc-panel .dc canvas, .dgc-panel .dc svg", timeout=20000)
                n = await pg.evaluate("() => (%s).charts.chart.rows.length" % G)
                assert n == 4, n
                await pg.evaluate("() => (%s).charts.chart.engine.dispatchAction({ type: 'highlight', seriesIndex: 0, dataIndex: 0 })" % G)
                # a mark's click, as the engine reports it (the pixel is the engine's business)
                await pg.evaluate("() => { const c = (%s).charts.chart; c.onMark({ seriesIndex: 0, dataIndex: 0, seriesName: 'USD', name: 'Credit', data: c.built.option.series[0].data[0], value: 1 }); }" % G)
                await pg.wait_for_function("() => (%s).model.filterModel.desk && (%s).model.answer.rows.filter((r) => r.kind === 'node').length === 1" % (G, G))
                f = await pg.evaluate("() => JSON.stringify((%s).model.filterModel)" % G)
                assert '"Credit"' in f and '"USD"' in f, f
                await pg.wait_for_function("() => (%s).charts.chart.rows.length === 1" % G)
                assert "Credit" in await pg.locator(".dgc-status").inner_text()
                await pg.locator(".dgc-panel").press("Escape")
                await pg.wait_for_function("() => Object.keys((%s).model.filterModel).length === 0 && (%s).model.answer.rows.filter((r) => r.kind === 'node').length === 4" % (G, G))
                snap = await pg.evaluate("() => (%s).charts.image('svg').type" % G)
                assert snap == "image/svg+xml"
                assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=240)
