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
"""The report words of ViewModel contract 1.7 (drishti-rachana SPEC 2.15.9), drawn by drishti-views in a real browser: a metric's delta tone as the
server wrote it and its series (spark), a table cell's data bar, colour scale and icon, the table's total row, a gauge's min, share and tone, a
histogram of the server's bins. Every figure is the producer's: nothing is added up, toned or scaled here; a 1.6 view (none of the words) is drawn as before."""
import pytest

from test_views_browser import ev, frame, run

pytestmark = pytest.mark.spread

VIEW = {
    "contract": "1.7", "ref": {"kind": "book", "id": "B-1"}, "title": {"pill": "Book", "id": "B-1"},
    "panels": [
        {"id": "cost", "kind": "metric", "data": {"value": {"text": "80", "emphasis": True}, "delta": {"text": "-10", "tone": "ok"}, "spark": [100, 104, 98, 110, 120]}},
        {"id": "rev", "kind": "metric", "data": {"value": {"text": "120", "emphasis": True}, "delta": {"text": "-20", "tone": "bad"}}},
        {"id": "t", "kind": "table", "data": {
            "columns": ["Desk", "PnL", "Risk"], "numeric": [False, True, True],
            "rows": [
                {"cells": [{"text": "Rates", "icon": "trend-up"}, {"text": "120.5", "bar": 1}, {"text": "30", "level": 1}]},
                {"cells": [{"text": "FX", "icon": "trend-down"}, {"text": "-40", "bar": 0.33}, {"text": "10", "level": 0}]},
                {"cells": [{"text": "Credit"}, {"text": "60", "bar": 0.5}, {"text": "20", "level": 0.5}]}],
            "total": {"cells": [{"text": "Total"}, {"text": "140.5"}, {"text": "60"}]}, "search": False}},
        {"id": "g", "kind": "gauge", "data": {"value": 120, "max": 150, "text": "70%", "min": 50, "tone": "warn"}},
        {"id": "g16", "kind": "gauge", "data": {"value": 90, "max": 100, "text": "90%"}},
        {"id": "h", "kind": "histogram", "data": {"bins": [{"from": 0, "to": 10, "count": 3, "label": "0 to 10"}, {"from": 10, "to": 20, "count": 7, "label": "10 to 20"}], "count": 10, "dropped": 0}}]}


def test_the_report_words_are_drawn_from_what_the_server_wrote(browsers):
    async def body(pg):
        await pg.evaluate("(v) => window.__harness.paint(v, { validate: 'off' })", VIEW)
        await frame(pg)
        got = await ev(pg, """{
          costDelta: R.querySelector('[data-panel=cost] .dv-metric-delta').className,
          spark: [!!R.querySelector('[data-panel=cost] svg.dv-metric-spark'), R.querySelector('[data-panel=cost] svg.dv-metric-spark').getAttribute('aria-label'), !!R.querySelector('[data-panel=rev] svg')],
          revDelta: R.querySelector('[data-panel=rev] .dv-metric-delta').className,
          bars: [...R.querySelectorAll('[data-panel=t] tbody tr')].map((r) => [...r.children].map((c) => { const n = c.querySelector('.dv-cell-bar'); return n ? n.style.getPropertyValue('--dv-bar') : null; })),
          heat: [...R.querySelectorAll('[data-panel=t] .dv-cell-heat')].map((n) => n.style.getPropertyValue('--dv-level')),
          icons: [...R.querySelectorAll('[data-panel=t] tbody tr')].map((r) => r.querySelectorAll('.dv-ic').length),
          total: [...R.querySelectorAll('[data-panel=t] .dv-total td, [data-panel=t] .dv-total th')].map((c) => c.textContent),
          gauge: ['aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'aria-valuetext'].map((a) => R.querySelector('[data-panel=g] .dv-gauge').getAttribute(a)),
          gaugeFill: [R.querySelector('[data-panel=g] .dv-gauge-fill').className, R.querySelector('[data-panel=g] .dv-gauge-fill').style.getPropertyValue('--dv-share')],
          gauge16: R.querySelector('[data-panel=g16] .dv-gauge-fill').className,
          bins: [...R.querySelectorAll('[data-panel=h] .dv-data tbody tr')].map((r) => r.textContent) }""")
        assert "dv-t-ok" in got["costDelta"] and "dv-t-bad" in got["revDelta"]          # the delta's colour is the server's tone: a fall that is good is green
        assert got["spark"] == [True, "from 100 to 120", False]
        assert got["bars"][0][1] == "1" and got["bars"][1][1] == "0.33" and got["bars"][2][1] == "0.5" and got["bars"][0][0] is None
        assert got["heat"] == ["1", "0", "0.5"]
        assert got["icons"] == [1, 1, 0]
        assert got["gauge"] == ["50", "150", "120", "70%"] and got["gaugeFill"] == ["dv-gauge-fill dv-t-warn", "0.7"]    # (120 - 50) / (150 - 50), the tone the server wrote
        assert "dv-t-warn" in got["gauge16"]                                                # a 1.6 gauge (no tone sent) keeps the dial's own 80 per cent rule
        assert got["bins"] == ["0 to 103", "10 to 207"]
    run(browsers, body, "view=V001")
