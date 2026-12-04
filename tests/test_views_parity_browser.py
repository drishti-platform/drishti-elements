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
"""The painter's parity with a server-drawn panel: the states of a computed or denied panel, the words of a cell, the accessibility
words, the host hooks. Each test paints one small view of the vector V001's frame with the panels it needs, in the fixture harness."""
import pytest
from test_views_browser import ev, frame, run

pytestmark = pytest.mark.spread

PAINT = """(panels, extra) => { const H = window.__harness, v = JSON.parse(JSON.stringify(H.vectors.views.find((x) => x.id === 'V001').view));
  v.panels = panels; v.strip = []; return H.paint(v, extra); }"""


async def paint(pg, panels, extra=None):
    await pg.evaluate("([p, e]) => (" + PAINT + ")(p, e)", [panels, extra])
    await frame(pg)


def kv(pid, fields, **more):
    return dict({"id": pid, "kind": "kv", "title": pid, "empty": False, "inferred": False, "data": {"fields": fields}}, **more)


def test_a_denied_panel_says_why_in_words_by_the_reason(browsers):
    async def body(pg):
        reasons = ["hidden for you", "not available to your role", "not active: VAR", "no access to team"]
        await paint(pg, [kv("p%d" % i, [], denied=r, data=None) for i, r in enumerate(reasons)])
        got = await ev(pg, "[...R.querySelectorAll('.dv-panel')].map((p) => [p.dataset.state, p.querySelector('.dv-denied-why').textContent])")
        assert [g[0] for g in got] == ["denied"] * 4
        assert "masked for you" in got[0][1] and "your role" in got[1][1] and "turned off the command" in got[2][1] and "another kind of entity" in got[3][1]
    run(browsers, body, "view=V001")


def test_a_computed_panel_draws_its_state_as_a_strip_over_the_last_result(browsers):
    async def body(pg):
        res = {"fields": [{"label": "VaR", "text": "1.2m"}]}
        await paint(pg, [
            kv("a", [], data=None, compute={"state": "computing", "connector": "var-engine", "progress": {"done": 2, "of": 8}, "hasResult": False}),
            kv("b", [], data=res, compute={"state": "computing", "connector": "var-engine", "hasResult": True}),
            kv("c", [], data=None, compute={"state": "failed", "connector": "var-engine", "message": "no scenarios", "requestId": "r-4"}),
            kv("d", [], data=res, compute={"state": "failed", "connector": "var-engine", "message": "timeout", "hasResult": True}),
            kv("e", [], data=None, compute={"state": "refused"}),
            kv("f", [], data=res, compute={"state": "stale", "connector": "var-engine", "message": "inputs changed"}),
            kv("g", [], data=res, compute={"state": "stale", "connector": "var-engine"})])
        got = await ev(pg, "Object.fromEntries([...R.querySelectorAll('.dv-panel')].map((p) => [p.dataset.panel, [p.dataset.state, p.querySelector('.dv-cmp').textContent, p.querySelector('.dv-cmp').getAttribute('role'), p.querySelector('.dv-panel-b').textContent.trim()]]))")
        assert got["a"][:3] == ["computing", "Computing 25% · var-engine", "status"]
        assert await ev(pg, "R.querySelector('[data-panel=a] .dv-cmp-fill').style.width") == "25%"
        assert got["b"][0] == "ready" and got["b"][1] == "Computing… · var-engine · showing the last result" and "1.2m" in got["b"][3]
        assert got["c"][:3] == ["failed", "var-engine could not compute this: no scenarios (request r-4)", "alert"]
        assert got["d"][1] == "var-engine could not compute this: timeout · showing the last result" and "1.2m" in got["d"][3]
        assert got["e"][1] == "Not computed: no reason given"
        assert got["f"][1] == "Stale · inputs changed" and got["g"][1] == "Stale · var-engine is recomputing"
        assert await ev(pg, "R.querySelectorAll('.dv-panel .dv-chip').length") == 0
        await pg.evaluate("""() => { const H = window.__harness, p = JSON.parse(JSON.stringify(H.handle.viewModel.panels[0])); p.compute = { state: 'computing', connector: 'var-engine', progress: { done: 6, of: 8 } };
            H.handle.patch({ seq: 1, patches: [{ op: 'panel', panel: p }] }); }""")
        await frame(pg)
        assert await ev(pg, "R.querySelector('[data-panel=a] .dv-cmp').textContent") == "Computing 75% · var-engine"
    run(browsers, body, "view=V001")


def test_a_cell_draws_an_external_address_a_list_and_the_inactive_words(browsers):
    async def body(pg):
        await paint(pg, [kv("k", [
            {"label": "Src", "text": "https://example.org/a?b=1"}, {"label": "Bad", "text": "javascript:alert(1)"}, {"label": "Space", "text": "https://x.org a b"},
            {"label": "Tags", "text": ["a", "b", "c"]}, {"label": "Cmd", "text": "VAR", "tone": "inactive"}])])
        got = await ev(pg, """(() => { const dd = [...R.querySelectorAll('[data-panel=k] dd')], a = dd[0].querySelector('a');
          return [a.getAttribute('href'), a.target, a.rel, a.title, dd[1].querySelector('a'), dd[2].querySelector('a'),
            [...dd[3].querySelectorAll('.dv-chip')].map((c) => c.textContent), dd[4].textContent, (dd[4].querySelector('[title]') || dd[4]).title]; })()""")
        assert got[:4] == ["https://example.org/a?b=1", "_blank", "noopener noreferrer nofollow", "https://example.org/a?b=1"]
        assert got[4] is None and got[5] is None and got[6] == ["a", "b", "c"]
        assert "not active" in got[7] and "turned this off" in got[8]
    run(browsers, body, "view=V001")


def test_a_chart_names_its_content_and_draws_its_legend_foot_and_entities(browsers):
    async def body(pg):
        line = {"x": ["a", "b"], "series": [{"label": "S", "values": [1, 2]}], "limit": 5, "limitLabel": "Cap", "markText": "mark 1", "source": {"kind": "desk", "id": "D-1"}}
        donut = {"shape": "donut", "total": "30", "bars": [{"label": "A", "value": 10, "text": "10"}, {"label": "B", "value": 20, "text": "20"}]}
        graph = {"nodes": [{"id": "n1", "label": "One", "focus": True, "link": {"kind": "desk", "id": "n1"}}, {"id": "n2"}], "edges": [{"from": "n1", "to": "n2"}]}
        wf = {"unit": "USD", "steps": [{"label": "Start", "value": 1, "text": "1"}, {"label": "End", "value": 2, "text": "2"}]}
        mk = lambda pid, kind, data: {"id": pid, "kind": kind, "title": pid, "empty": False, "inferred": False, "data": data}
        await paint(pg, [mk("ln", "line", line), mk("dn", "hbar", donut), mk("gr", "graph", graph), mk("wf", "waterfall", wf)])
        got = await ev(pg, """(() => { const q = (s) => R.querySelector(s);
          return { lbl: ['ln', 'dn', 'gr', 'wf'].map((p) => q('[data-panel=' + p + '] [role=img]').getAttribute('aria-label')),
            legend: [...R.querySelectorAll('[data-panel=ln] .dv-legend li')].map((l) => l.textContent), foot: q('[data-panel=ln] .dv-chart-foot').textContent,
            donut: [...R.querySelectorAll('[data-panel=dn] .dv-legend li')].map((l) => l.textContent.replace(/\\s+/g, ' ').trim()),
            ents: [...R.querySelectorAll('[data-panel=gr] .dv-entities li')].map((l) => l.textContent), wf: q('[data-panel=wf] .dv-data thead').textContent }; })()""")
        assert got["lbl"] == ["ln: a, b", "dn: 2 shares of 30", "gr: 2 entities, 1 relations", "wf: 2 steps, ending at 2"]
        assert got["legend"] == ["S", "Cap"] and "mark 1" in got["foot"] and "D-1" in got["foot"]
        assert got["donut"] == ["A 10 · 33.3%", "B 20 · 66.7%"]
        assert got["ents"][0].endswith("this view") and "One" in got["ents"][0] and "n2" in got["ents"][1]
        assert got["wf"] == "StepAmount (USD)"
    run(browsers, body, "view=V001")


def test_host_hooks_data_path_pivot_sutra_and_the_metric_label(browsers):
    async def body(pg):
        tbl = {"id": "t", "kind": "table", "title": "T", "empty": False, "inferred": False,
               "data": {"columns": ["A"], "numeric": [False], "pivot": {"source": "orders"}, "rows": [{"cells": [{"text": "x", "path": "$.A"}], "path": "$.r0", "ev": "e1", "highlight": False}]}}
        met = {"id": "m", "kind": "metric", "title": "M", "empty": False, "inferred": False, "data": {"value": {"label": "Booked", "text": "5", "path": "$.B"}, "unit": "EUR", "delta": {"text": "+1"}}}
        prov = {"id": "pv", "kind": "provenance", "title": "P", "empty": False, "inferred": False, "data": {"fields": [{"label": "Layout", "text": "Sutra risk v3 + inference"}]}}
        await paint(pg, [tbl, met, prov])
        await pg.evaluate("""() => { const H = window.__harness, v = JSON.parse(JSON.stringify(H.handle.viewModel)); H.options.links.pivot = (s) => '/pivot?source=' + s; H.options.links.sutra = (n, ver) => '/studio?sutra=' + n + '@' + ver; H.paint(v); }""")
        await frame(pg)
        got = await ev(pg, """(() => ({ cell: R.querySelector('[data-panel=t] td [data-path]').dataset.path, row: R.querySelector('[data-panel=t] tbody tr').dataset.path, tab: R.querySelector('[data-panel=t] tbody tr').getAttribute('tabindex'),
          pivot: R.querySelector('[data-panel=t] a.dv-pivot').getAttribute('href'), metric: R.querySelector('[data-panel=m] .dv-metric').getAttribute('aria-label'), label: R.querySelector('[data-panel=m] .dv-metric-label').textContent,
          mpath: R.querySelector('[data-panel=m] .dv-metric-value').dataset.path, sutra: R.querySelector('[data-panel=pv] a.dv-sutra').getAttribute('href'), pv: R.querySelector('[data-panel=pv] dd').textContent }))()""")
        assert got["cell"] == "$.A" and got["row"] == "$.r0" and got["tab"] == "0" and got["pivot"] == "/pivot?source=orders"
        assert got["metric"] == "M: 5 EUR, change +1" and got["label"] == "Booked" and got["mpath"] == "$.B"
        assert got["sutra"] == "/studio?sutra=risk@3" and got["pv"] == "Sutra risk v3 + inference"
    run(browsers, body, "view=V001")


def test_the_phone_tier_draws_a_spark_a_list_and_show_all(browsers):
    async def body(pg):
        spark = {"id": "s", "kind": "line", "title": "Spark", "empty": False, "inferred": False, "data": {"x": ["a"], "series": []},
                 "phone": {"tier": "glance", "compact": True, "unit": "chart", "spark": {"w": 100, "h": 20, "lines": [{"label": "VaR", "last": "1.2m", "change": "+2%", "tone": "pos", "points": "0,10 100,5"}], "x0": "a", "x1": "b"}}}
        lst = {"id": "l", "kind": "table", "title": "List", "empty": False, "inferred": False, "data": {"columns": ["A"], "rows": []}, "phone": {"tier": "list", "list": [{"label": "L1", "text": "9"}]}}
        await paint(pg, [spark, lst])
        got = await ev(pg, """({ spark: R.querySelector('[data-panel=s] .dv-ph-spark').getAttribute('aria-label'), fig: R.querySelector('[data-panel=s] .dv-ph-fig').textContent, all: R.querySelector('[data-panel=s] .dv-phone-all').textContent,
          list: R.querySelector('[data-panel=l] .dv-ph-list').textContent, nolist: R.querySelector('[data-panel=l] .dv-phone-all') })""")
        assert got["spark"] == "Spark: VaR 1.2m, +2%" and "1.2m" in got["fig"] and got["all"] == "Show the chart" and got["list"] == "L19" and got["nolist"] is None
        await pg.evaluate("() => { window.__got = []; window.__harness.handle.on('phone-all', (e) => window.__got.push(e.detail.panel)); }")
        await pg.evaluate("() => window.__harness.handle.element ? 0 : 0")
        await ev(pg, "R.querySelector('[data-panel=s] .dv-phone-all').click()")
        assert await pg.evaluate("window.__got") == ["s"]
    run(browsers, body, "view=V001")


def test_a_table_with_levels_is_a_drill_walked_one_level_at_a_time(browsers):
    async def body(pg):
        rows = [{"cells": [{"text": "EMEA"}, {"text": "3"}], "crumb": "EMEA", "children": [
            {"cells": [{"text": "UK"}, {"text": "2"}], "crumb": "UK", "children": []},
            {"cells": [{"text": "FR"}, {"text": "1"}], "crumb": "FR", "children": []}], "kidsTotal": {"cells": [{"text": "Total"}, {"text": "3"}]}},
            {"cells": [{"text": "APAC"}, {"text": "0"}], "crumb": "APAC", "children": []}]
        await paint(pg, [{"id": "d", "kind": "table", "title": "Regions", "empty": False, "inferred": False,
                         "data": {"columns": ["Region", "Trades"], "numeric": [False, True], "rows": rows, "levels": [{"title": "Countries", "columns": ["Country", "Trades"], "numeric": [False, True]}]}}])
        sel = "[data-panel=d] .dv-dr-level"
        await pg.wait_for_selector(sel + " tbody tr", timeout=10000)
        assert await ev(pg, "!!R.querySelector('[data-panel=d] .dv-filter:not([hidden])')")                    # search is on by default
        await ev(pg, "R.querySelector('.dv-dr-level tbody tr').click()")
        got = await ev(pg, "[[...R.querySelectorAll('.dv-dr-crumbs li')].map((l) => l.textContent), [...R.querySelectorAll('.dv-dr-level tbody tr')].map((r) => r.firstChild.textContent), R.querySelector('.dv-dr-level tfoot').textContent]")
        assert got[0] == ["Regions", "EMEA"] and got[1] == ["UK", "FR"] and "Total" in got[2]
        await pg.keyboard.press("Escape")
        assert await ev(pg, "[...R.querySelectorAll('.dv-dr-crumbs li')].length") == 1
    run(browsers, body, "view=V001")
