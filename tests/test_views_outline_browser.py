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
"""The painter's structure for a reader of the page: one heading outline from the host's starting level (no skipped level), landmarks with
names, every form control with a label and its required mark, and the words and roles of the states. An axe-like structural read of the
drawn view (heading order, landmark names, label association), in the light and the dark theme."""
import pytest
from test_views_browser import ev, frame, run

pytestmark = pytest.mark.spread

PAINT = """([panels, extra, top]) => { const H = window.__harness, v = JSON.parse(JSON.stringify(H.vectors.views.find((x) => x.id === 'V001').view));
  v.contract = '1.5'; v.panels = panels; v.strip = []; Object.assign(v, top || {}); return H.paint(v, extra); }"""

OUTLINE = """(() => [...R.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) => [Number(h.tagName[1]), h.textContent.trim()]))()"""

STRUCTURE = """(() => {
  const labelled = (c) => !!(c.getAttribute('aria-label') || c.getAttribute('aria-labelledby') || (c.id && R.querySelector('label[for="' + CSS.escape(c.id) + '"]')) || c.closest('label'));
  return { unlabelled: [...R.querySelectorAll('input:not([type=hidden]), select, textarea')].filter((c) => !labelled(c)).map((c) => c.outerHTML.slice(0, 80)),
    unnamed: [...R.querySelectorAll('form, nav, [role=search], [role=region]')].filter((l) => !l.getAttribute('aria-label') && !l.getAttribute('aria-labelledby')).map((l) => l.outerHTML.slice(0, 60)) };
})()"""


def panel(pid, kind, data, **more):
    return dict({"id": pid, "kind": kind, "title": pid, "empty": False, "inferred": False, "data": data}, **more)


def kv(pid, **more):
    return panel(pid, "kv", {"fields": [{"label": "A", "text": "1"}]}, **more)


def table(pid):
    return panel(pid, "table", {"columns": ["A", "B"], "rows": [{"cells": [{"text": "x"}, {"text": "y"}]}], "numeric": [False, False]})


def no_skips(outline, base):
    assert outline and outline[0][0] == base, outline
    assert all(b[0] <= a[0] + 1 for a, b in zip(outline, outline[1:])), outline


async def paint(pg, panels, extra=None, top=None):
    await pg.evaluate(PAINT, [panels, extra, top])
    await frame(pg)
    await pg.wait_for_function("() => { const R = document.getElementById('hx-view').shadowRoot; return !R.querySelector('[data-state=lazy]') && !R.querySelector('[aria-busy=true]'); }", timeout=15000)
    await frame(pg)


@pytest.mark.parametrize("theme", ["light", "terminal"])
@pytest.mark.parametrize("base", [1, 2])
def test_the_headings_follow_the_hosts_starting_level_and_never_skip(browsers, theme, base):
    async def body(pg):
        group = panel("grp", "group", {"layout": "stack", "groups": [{"title": "Desk", "panels": [kv("inner")]}, {"panels": [kv("bare")]}], "more": 0})
        cols = panel("tb", "tabs", {"layout": "columns", "tabs": [{"title": "One", "fields": [{"label": "A", "text": "1"}], "panels": [kv("tabbed")]}]})
        await paint(pg, [kv("a"), table("b"), group, cols], {"headingLevel": base})
        out = await ev(pg, OUTLINE)
        no_skips(out, base)
        assert [h[1] for h in out if h[0] == base] and out[0][0] == base                       # the view's title
        levels = {h[1]: h[0] for h in out}
        assert levels["a"] == levels["b"] == levels["grp"] == levels["tb"] == base + 1
        assert levels["Desk"] == base + 2 and levels["inner"] == base + 3 and levels["bare"] == base + 2
        assert levels["One"] == base + 2 and levels["tabbed"] == base + 3
        assert await ev(pg, "R.querySelector('[data-panel=a]').getAttribute('aria-labelledby') === R.querySelector('[data-panel=a] h' + %d).id" % (base + 1))
    run(browsers, body, "view=V001&theme=" + theme)


@pytest.mark.parametrize("theme", ["light", "terminal"])
def test_a_host_that_sets_the_panel_level_keeps_its_own_outline(browsers, theme):
    """panelLevel: a host page whose outline is a title h1, its groups h2 and every panel h3 (the console's entity page) draws exactly that."""
    async def body(pg):
        group = panel("grp", "group", {"layout": "stack", "groups": [{"title": "Desk", "panels": [kv("inner")]}, {"panels": [kv("bare")]}], "more": 0})
        await paint(pg, [kv("a"), table("b"), group], {"headingLevel": 1, "panelLevel": 3})
        out = await ev(pg, OUTLINE)
        assert out[0][0] == 1, out
        levels = {h[1]: h[0] for h in out}
        assert levels["a"] == levels["b"] == levels["grp"] == levels["inner"] == levels["bare"] == 3 and levels["Desk"] == 2, out
        await paint(pg, [kv("a"), kv("b"), kv("c")], {"headingLevel": 1, "panelLevel": 3}, {"layout": {"sections": [{"id": "s1", "title": "Section"}], "place": {"b": {"section": "s1"}, "c": {"section": "s1"}}}})
        out = await ev(pg, OUTLINE)
        levels = {h[1].split(" ")[0] if h[1].startswith("Section") else h[1]: h[0] for h in out}
        assert levels["Section"] == 2 and levels["b"] == levels["c"] == levels["a"] == 3, out
    run(browsers, body, "view=V001&theme=" + theme)


@pytest.mark.parametrize("theme", ["light", "terminal"])
def test_the_right_column_is_a_named_complementary_region(browsers, theme):
    async def body(pg):
        await paint(pg, [kv("a"), kv("b", area="right")])
        got = await ev(pg, "[...R.querySelectorAll('[role=complementary]')].map((e) => [e.getAttribute('aria-label'), !!e.querySelector('[data-panel=b]'), !!e.querySelector('[data-panel=a]')])")
        assert got == [["Context", True, False]], got
        await paint(pg, [kv("a")])
        assert await ev(pg, "R.querySelectorAll('[role=complementary]').length") == 0
    run(browsers, body, "view=V001&theme=" + theme)


@pytest.mark.parametrize("theme", ["light", "terminal"])
def test_sections_sit_between_the_view_and_their_panels(browsers, theme):
    async def body(pg):
        await paint(pg, [kv("a"), kv("b"), kv("c")], None, {"layout": {"sections": [{"id": "s1", "title": "Section"}], "place": {"b": {"section": "s1"}, "c": {"section": "s1"}}}})
        out = await ev(pg, OUTLINE)
        no_skips(out, 2)
        levels = {h[1].split(" ")[0] if h[1].startswith("Section") else h[1]: h[0] for h in out}
        assert levels["a"] == 3 and levels["Section"] == 3 and levels["b"] == levels["c"] == 4, out
    run(browsers, body, "view=V001&theme=" + theme)


@pytest.mark.parametrize("theme", ["light", "terminal"])
def test_forms_tables_and_states_have_names_labels_and_roles(browsers, theme):
    async def body(pg):
        form = panel("f", "form", {"fields": [], "values": {}}, form={"fields": [{"id": "who", "label": "Name", "type": "string", "required": True}, {"id": "n", "label": "How many", "type": "integer"}], "rules": []})
        await paint(pg, [form, table("t"), dict(panel("d", "kv", None), denied="hidden for you"), dict(panel("e", "kv", None), error="E-1 broke")])
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelector('form')", timeout=15000)
        s = await ev(pg, STRUCTURE)
        assert s == {"unlabelled": [], "unnamed": []}, s
        got = await ev(pg, """(() => { const f = R.querySelector('form'), who = [...R.querySelectorAll('input')].find((i) => i.getAttribute('aria-required') === 'true');
          return [f.getAttribute('aria-label'), !!who.required, R.querySelector('label[for="' + who.id + '"]').textContent.includes('Name'),
                  R.querySelector('[role=search]').getAttribute('aria-label'), R.querySelector('input[type=search]').getAttribute('aria-label')]; })()""")
        assert got == ["f", True, True, "Filter rows", "Filter rows"], got
        states = await ev(pg, "[...R.querySelectorAll('[data-panel=d] .drishti-state[role=status], [data-panel=e] .drishti-state[role=alert]')].map((s) => s.textContent.trim().replace(/\\s+/g, ' '))")
        assert states[0].startswith("Hidden for you It follows a value that is masked for you")
        assert states[1].startswith("No data available The data did not have the shape this panel expects.") and "E-1 broke" in states[1]
    run(browsers, body, "view=V001&theme=" + theme)


@pytest.mark.parametrize("theme", ["light", "terminal"])
def test_a_panel_help_link_is_drawn_only_when_the_host_gives_an_address(browsers, theme):
    async def body(pg):
        await paint(pg, [kv("a", title="Booked")])
        assert await ev(pg, "R.querySelectorAll('.dv-help').length") == 0                       # an embed: no link
        await pg.evaluate("""([panels]) => { const H = window.__harness, v = JSON.parse(JSON.stringify(H.vectors.views.find((x) => x.id === 'V001').view));
            v.contract = '1.5'; v.panels = panels; v.strip = []; return H.paint(v, { links: Object.assign({}, H.options.links, { help: (p) => '/help/panels#' + p.kind }) }); }""", [[kv("a", title="Booked")]])
        await frame(pg)
        got = await ev(pg, "(() => { const a = R.querySelector('.dv-panel-h .dv-help'); return [a.getAttribute('href'), a.getAttribute('aria-label'), a.textContent, getComputedStyle(a).display]; })()")
        assert got[:3] == ["/help/panels#kv", "Help: Booked", "?"] and got[3] != "none", got
    run(browsers, body, "view=V001&theme=" + theme)
