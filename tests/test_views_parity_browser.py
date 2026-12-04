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
            [...dd[3].querySelectorAll('.dv-chip')].map((c) => c.textContent), dd[4].textContent, dd[4].title]; })()""")
        assert got[:4] == ["https://example.org/a?b=1", "_blank", "noopener noreferrer nofollow", "https://example.org/a?b=1"]
        assert got[4] is None and got[5] is None and got[6] == ["a", "b", "c"]
        assert "not active" in got[7] and "turned this off" in got[8]
    run(browsers, body, "view=V001")
