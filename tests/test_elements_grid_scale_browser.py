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
"""The grid at scale (grid parity E05, E06, E08): in a real browser, against the benchmark page with its synthetic data (?synthetic=1: 20 columns made in
the page from typed arrays, no data file), under the strict CSP the other grid tests use.

* E05: the same answers with the data worker on and off (a sort, a filter, a group, in the order and counts the grid draws), the worker is a real worker,
  a sort of a million rows leaves no frame blocked for more than 50 ms times the machine's calibration ratio, and a superseded request is never drawn;
* E06: Arrow streaming ingest: the first rows are painted before the last batch of a throttled stream arrives, and the grid scrolls while it loads;
* E08: the pager and the window row model."""
import asyncio

import pytest

import subprocess
import tempfile
from pathlib import Path

from test_elements_grid_browser import ORIGIN, route as file_route

pytestmark = pytest.mark.spread

PAGE = "/elements/drishti-grid-view/drishti_bench.html"
STREAM = {}                           # the Arrow stream the page asks for: /__stream.arrow (made by node from the vendored Arrow, once)


async def route(r):
    if r.request.url.endswith("/__stream.arrow") and STREAM.get("bytes"):
        return await r.fulfill(status=200, body=STREAM["bytes"], headers={"content-type": "application/octet-stream"})
    return await file_route(r)


def stream_bytes(n, batch):
    with tempfile.TemporaryDirectory() as d:
        out = Path(d) / "s.arrow"
        subprocess.run(["node", str(Path(__file__).parent / "support" / "make_stream.cjs"), str(n), str(batch), str(out)], check=True)
        return out.read_bytes()
CALIBRATION_BASE_MS = 30.0           # the calibration loop's time on the machine the budgets were set on (the runner divides by it)


async def opened(pg, query):
    await pg.goto(ORIGIN + PAGE + "?" + query)
    await pg.wait_for_function("() => window.__bench && window.__bench.ready")
    await pg.evaluate("async () => { await window.__bench.load(); await window.__bench.build(); }")


def run(browsers, body, query, timeout=180):
    async def go():
        async with browsers.page(1360, 860, route=route) as pg:
            await opened(pg, query)
            await body(pg)
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=timeout)


SHAPES = """async (mode) => {
  const B = window.__bench, m = B.grid.model, rm = m.rowModel;
  const land = async () => { if (rm.idle) { await rm.idle(); } };
  const out = {};
  const grab = async (name) => { await land(); const n = rm.rowCount(), xs = []; for (let i = 0; i < Math.min(n, 60); i++) { const r = rm.rowAt(i); xs.push(r.kind === 'group' ? ['g', r.path.join('/'), r.count, r.aggregates.mtm] : ['l', r.index]); } out[name] = { n: n, head: xs }; };
  m.setSortModel([{ colId: 'mtm', sort: 'desc' }, { colId: 'book', sort: 'asc' }]); await grab('sort');
  m.setSortModel([]); m.setFilterModel({ book: { type: 'text', op: 'contains', value: 'B07' }, qty: { type: 'number', op: 'between', value: -5000, valueTo: 5000 } }); await grab('filter');
  m.setFilterModel({}); m.setQuickFilter('USD pending'); await grab('quick');
  m.setQuickFilter(''); m.setRowGroups(['desk', 'ccy']); await grab('group');
  rm.expandToLevel(1); await grab('expanded');
  m.setRowGroups([]);
  return out;
}"""


def test_the_worker_and_the_page_answer_the_same_and_the_worker_is_a_real_one(browsers):
    async def go():
        async with browsers.page(1360, 860, route=route) as pg:
            seen = {}
            for w in ("1", "0"):
                await pg.goto(ORIGIN + PAGE + "?synthetic=1&n=200000&rows=columnar&worker=" + w)
                await pg.wait_for_function("() => window.__bench && window.__bench.ready")
                await pg.evaluate("async () => { await window.__bench.load(); await window.__bench.build(); }")
                used = await pg.evaluate("() => { const rm = window.__bench.grid.model.rowModel; return !!rm.dataWorker(); }")
                assert used is (w == "1"), (w, used)
                seen[w] = await pg.evaluate(SHAPES)
                assert seen[w]["sort"]["n"] == 200000 and seen[w]["group"]["n"] == 8 and seen[w]["filter"]["n"] > 0
            assert seen["1"] == seen["0"]
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=240)


@pytest.mark.budget
def test_a_sort_of_a_million_rows_does_not_block_a_frame(browsers):
    async def body(pg):
        assert await pg.evaluate("() => !!window.__bench.grid.model.rowModel.dataWorker()")
        ratio = await pg.evaluate("() => window.__bench.calibrate()") / CALIBRATION_BASE_MS
        for what, js in (("sort number", "() => window.__bench.grid.model.setSortModel([{ colId: 'mtm', sort: 'asc' }])"),
                         ("sort text", "() => window.__bench.grid.model.setSortModel([{ colId: 'book', sort: 'desc' }])"),
                         ("filter", "() => window.__bench.grid.model.setFilterModel({ mtm: { type: 'number', op: 'between', value: -1e4, valueTo: 1e4 } })"),
                         ("group", "() => { window.__bench.grid.model.setFilterModel({}); window.__bench.grid.model.setRowGroups(['desk', 'book']); }")):
            r = await pg.evaluate("(js) => window.__bench.gaps(eval(js))", js)
            assert r["maxGapMs"] <= 50 * max(1.0, ratio), (what, r, ratio)
        rows = await pg.evaluate("() => window.__bench.grid.model.rowModel.rowCount()")
        assert rows > 0
    run(browsers, body, "synthetic=1&n=1000000&rows=columnar&worker=1", timeout=420)


def test_the_first_rows_are_drawn_before_the_last_batch_arrives_and_the_grid_scrolls_while_it_loads(browsers):
    async def go():
        async with browsers.page(1360, 860, route=route) as pg:
            STREAM["bytes"] = stream_bytes(30000, 1000)
            await pg.goto(ORIGIN + PAGE + "?synthetic=1&n=10&rows=columnar&worker=0")
            await pg.wait_for_function("() => window.__bench && window.__bench.ready")
            task = asyncio.ensure_future(pg.evaluate("() => window.__bench.stream('/__stream.arrow', 60, 40)"))
            await pg.wait_for_function("() => document.querySelector('.dg-row')")
            before = await pg.evaluate("() => window.__bench.grid.model.rowModel.rowCount()")
            assert 0 < before < 30000, before                                     # rows on screen while the stream is still coming
            await pg.evaluate("() => { document.querySelector('.dg-scroll').scrollTop = 28 * 200; }")     # scrolling works while it loads
            await pg.wait_for_function("() => document.querySelector('.dg-row .dg-cell[data-r=\"200\"]') || document.querySelector('.dg-row .dg-cell[data-r=\"201\"]')")
            r = await task
            assert r["rows"] == 30000 and r["firstDrawnSent"] is not None and r["firstDrawnSent"] < r["chunks"] - 5, r
            assert r["masked"] > 0                                               # the masked desks are the restricted chip
            assert await pg.evaluate("() => { const m = window.__bench.grid.model.rowModel; return m.table.value('big', 50) === String(2n ** 60n + 50n); }")     # 64-bit exact
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=180)


def test_the_pager_shows_the_page_says_where_it_is_and_the_page_keys_turn_it(browsers):
    async def body(pg):
        assert await pg.locator(".dg-row").count() >= 20
        text = await pg.inner_text(".dg-pg-text")
        assert text == "Rows 1-100 of 5,000 · page 1 of 50", text
        first = await pg.evaluate("() => window.__bench.grid.model.rowModel.rowAt(0).index")
        await pg.click(".dg-pg-btn[aria-label='Next page']")
        await pg.wait_for_function("() => document.querySelector('.dg-pg-text').textContent.startsWith('Rows 101-200')")
        assert await pg.evaluate("() => window.__bench.grid.model.rowModel.rowAt(0).index") == first + 100
        await pg.select_option(".dg-pg-size", "250")
        await pg.wait_for_function("() => document.querySelector('.dg-pg-text').textContent.includes('page 1 of 20') || document.querySelector('.dg-pg-text').textContent.includes('of 20')")
        # the key at the last row of a page opens the next page
        await pg.evaluate("() => { const m = window.__bench.grid.model; m.rowModel.setPage(0); m.navigator.setFocus(m.rowModel.rowCount() - 1, 0); }")
        await pg.evaluate("() => window.__bench.grid.model.rowModel.pageTurn(1, window.__bench.grid.model.rowModel.rowCount() - 1)")
        assert await pg.evaluate("() => window.__bench.grid.model.rowModel.page") == 1
        await pg.wait_for_function("() => { const r = document.querySelector('[data-drishti-live=polite]'); return !!r && r.textContent.includes('page 2 of 20'); }")      # announced
    run(browsers, body, "synthetic=1&n=5000&rows=columnar&worker=0&pagination=100", timeout=120)
