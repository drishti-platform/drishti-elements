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

"""The measured renderer differences of the console's real-shadow comparison (i9d): what a reader of the page finds in the painter's drawing that
the server-drawn page has: no heading for a panel without a title, the empty table's column headers, the controls' kinds, the dense table, the
disabled reasons and buttons of actions and alerts, the group headings, the chart words and the provenance links. Each in the light and the dark theme."""
import pytest
from test_views_browser import ORIGIN, ev, frame, run
from test_views_outline_browser import OUTLINE, kv, panel, paint, table

pytestmark = pytest.mark.spread
THEMES = ["light", "terminal"]


@pytest.mark.parametrize("theme", THEMES)
def test_a_panel_without_a_title_has_no_heading_but_keeps_its_name(browsers, theme):
    async def body(pg):
        await paint(pg, [kv("named"), kv("bare", title=""), table("t")], None, None)
        out = await ev(pg, OUTLINE)
        assert [h[1] for h in out if h[0] == 3] == ["named", "t"], out
        assert await ev(pg, "(() => { const p = R.querySelector('[data-panel=bare]'), n = R.getElementById(p.getAttribute('aria-labelledby')); return [p.getAttribute('role'), n.hidden, n.localName, n.textContent]; })()") == ["group", True, "span", "bare"]
        await paint(pg, [kv("bare", title="Now named")])                                 # painted again with a title, it is a heading
        assert [3, "Now named"] in await ev(pg, OUTLINE)
    run(browsers, body, "view=V001&theme=" + theme)


@pytest.mark.parametrize("theme", THEMES)
def test_an_empty_table_keeps_its_column_headers_and_says_it_is_empty(browsers, theme):
    async def body(pg):
        none = panel("none", "table", {"columns": ["Created", "Expires"], "rows": [], "numeric": [False, False]}, empty=True)
        await paint(pg, [none, panel("gone", "table", None, empty=True), panel("nocols", "table", {"columns": [], "rows": [], "numeric": []}, empty=True)])
        got = await ev(pg, """(() => [...R.querySelectorAll('[data-panel=none] th')].map((t) => t.textContent.trim()).concat([R.querySelector('[data-panel=none] .dv-empty-row').textContent.trim()]))()""")
        assert got == ["Created", "Expires", "No data available"], got
        assert await ev(pg, "[R.querySelector('[data-panel=gone] table'), R.querySelector('[data-panel=nocols] table')].map((t) => !!t)") == [False, False]     # no columns: the state block, as before
        assert await ev(pg, "R.querySelector('[data-panel=gone] .drishti-state') !== null")
        full = panel("full", "table", {"columns": ["A"], "rows": [{"cells": [{"text": "x"}], "highlight": False, "path": ""}], "numeric": [False], "emptyLabel": "No versions yet"}, empty=True)
        await paint(pg, [full])                                                                                            # empty: true with rows: the producer says nothing to show
        assert await ev(pg, "[R.querySelector('[data-panel=full] table'), R.querySelector('[data-panel=full] .drishti-state-text').textContent]") == [None, "No versions yet"]
    run(browsers, body, "view=V001&theme=" + theme)


@pytest.mark.parametrize("theme", THEMES)
def test_an_alerts_actions_are_buttons_inside_it_and_a_disabled_one_says_why(browsers, theme):
    async def body(pg):
        ask = {"id": "ask", "label": "Ask", "icon": None, "tone": None, "confirm": False, "requires": None, "effects": [{"do": "host", "action": "ask"}]}
        off = dict(ask, id="print", label="Print", disabled="nothing to print yet")
        alert = panel("cost", "alert", {"is": "info", "tone": "accent", "text": "Asking runs the model as you and may cost money.", "links": []}, actions=[ask, off], title="")
        await paint(pg, [alert])
        await pg.wait_for_function("() => { const e = document.getElementById('hx-view'), R = e.shadowRoot || e; return !!R.querySelector('[data-panel=cost] .dv-alert button'); }")
        got = await ev(pg, """(() => { const a = R.querySelector('[data-panel=cost] .dv-alert'), b = [...a.querySelectorAll('button')];
          return [b.map((x) => x.textContent.trim()), b.map((x) => x.disabled), a.getAttribute('role'), a.innerText.replace(/\\s+/g, ' ').trim(),
                  R.querySelectorAll('[data-panel=cost] .dv-panel-acts button').length, !!a.querySelector('.dv-why'), a.textContent]; })()""")
        assert got[0] == ["Ask", "Print"] and got[1] == [False, True] and got[2] == "status", got
        assert got[3].startswith("Asking runs the model as you and may cost money. Ask") and "nothing to print yet" in got[3] and got[4] == 0 and got[5], got
        assert got[6].startswith("Asking runs the model as you and may cost money. Ask"), got[6]      # a text extract (textContent) reads the words and the button apart, as innerText does
        await ev(pg, "R.querySelector('[data-panel=cost] .dv-alert button').click()")
    run(browsers, body, "view=V001&theme=" + theme)


@pytest.mark.parametrize("theme", THEMES)
def test_a_row_action_with_a_reason_is_disabled_and_says_why(browsers, theme):
    async def body(pg):
        def act(i, label, **more):
            return dict({"id": i, "label": label, "icon": None, "tone": "bad" if i == "del" else None, "confirm": False, "requires": None, "effects": [{"do": "host", "action": i}]}, **more)
        rows = [{"cells": [{"text": "alice"}], "highlight": False, "path": "", "actions": [act("edit", "Edit"), act("del", "Delete", disabled="You cannot delete yourself")]},
                {"cells": [{"text": "bob"}], "highlight": False, "path": "", "actions": [act("edit", "Edit"), act("del", "Delete")]}]
        await paint(pg, [panel("users", "table", {"columns": ["User"], "rows": rows, "numeric": [False]})])
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelectorAll('.dv-ra-btn').length === 4", timeout=15000)
        got = await ev(pg, """(() => [...R.querySelectorAll('tbody tr')].map((tr) => [...tr.querySelectorAll('.dv-ra-btn')].map((b) => [b.textContent.trim(), b.disabled, b.title, (R.getElementById(b.getAttribute('aria-describedby') || 'none') || {}).textContent || ''])))()""")
        assert got == [[["Edit", False, "", ""], ["Delete", True, "You cannot delete yourself", "You cannot delete yourself"]], [["Edit", False, "", ""], ["Delete", False, "", ""]]], got
    run(browsers, body, "view=V001&theme=" + theme)


def control(cid, kind, label, **more):
    return dict({"id": cid, "kind": kind, "label": label, "placement": "strip", "options": [], "value": "", "reads": []}, **more)


@pytest.mark.parametrize("theme", THEMES)
def test_strip_controls_are_the_right_input_kinds_and_a_search_is_a_landmark(browsers, theme):
    async def body(pg):
        await paint(pg, [kv("a")], None, {"controls": [control("q", "search", "Search users"), control("vs", "date", "Compare with", value="2026-11-02", min="2026-01-01", max="2026-12-31")]})
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelectorAll('[data-ctl] input').length === 2", timeout=15000)
        got = await ev(pg, """(() => { const q = R.querySelector('[data-ctl=q]'), d = R.querySelector('[data-ctl=vs]'), name = (e) => R.getElementById(e.getAttribute('aria-labelledby')).textContent;
          const i = d.querySelector('input'); return [q.getAttribute('role'), name(q), q.querySelector('input').type, d.getAttribute('role'), i.type, i.value, i.min, i.max, name(d)]; })()""")
        assert got == ["search", "Search users", "search", "group", "date", "2026-11-02", "2026-01-01", "2026-12-31", "Compare with"], got
        await ev(pg, "(() => { const i = R.querySelector('[data-ctl=vs] input'); i.value = '2026-11-05'; i.dispatchEvent(new Event('change', { bubbles: true })); })()")
        await pg.wait_for_function("() => window.__harness.handle.controlQuery().includes('ctl.vs=2026-11-05')", timeout=5000)
    run(browsers, body, "view=V001&theme=" + theme)


@pytest.mark.parametrize("theme", THEMES)
def test_a_form_field_of_type_bool_is_a_checkbox_and_the_required_mark_is_not_in_the_name(browsers, theme):
    async def body(pg):
        fields = [{"id": "name", "label": "Name", "type": "text", "bind": "name", "required": True, "editableBy": [], "onNew": True},
                  {"id": "active", "label": "Active", "type": "bool", "bind": "active", "required": False, "editableBy": [], "onNew": True}]
        await paint(pg, [panel("f", "form", {"fields": [], "values": {}}, form={"fields": fields, "rules": []})])
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelector('form input')", timeout=15000)
        got = await ev(pg, """(() => { const f = R.querySelector('form');
          const ins = [...f.querySelectorAll('input')], by = (t) => ins.find((i) => R.querySelector('label[for="' + i.id + '"]') && R.querySelector('label[for="' + i.id + '"]').textContent.trim() === t);
          const n = by('Name'), a = by('Active');
          return [n && n.type, n && n.required, !!a && a.type, [...f.querySelectorAll('label')].map((l) => l.textContent.trim()), getComputedStyle(R.querySelector('label.di-label-req'), '::after').content]; })()""")
        assert got[0] == "text" and got[1] is True and got[2] == "checkbox" and got[3] == ["Name", "Active"], got
        assert got[4].startswith('" *"'), got                      # drawn by the sheet (the alternative text, where supported, keeps it out of the name)
    run(browsers, body, "view=V001&theme=" + theme)


@pytest.mark.parametrize("theme", THEMES)
def test_the_items_of_a_group_without_a_title_sit_at_the_panels_own_level(browsers, theme):
    async def body(pg):
        titled = panel("titled", "group", {"layout": "stack", "groups": [{"title": "Desk", "panels": [kv("a")]}], "more": 0})
        bare = panel("bare", "group", {"layout": "stack", "groups": [{"title": "Loads", "panels": [kv("b"), panel("c", "kv", {"fields": [{"label": "A", "text": "1"}]}, title="")]},
                                                                    {"title": "", "panels": [kv("d")]}], "more": 0}, title="")
        await paint(pg, [titled, bare], {"headingLevel": 1})
        out = {h[1]: h[0] for h in await ev(pg, OUTLINE) if h[0] > 1}
        assert out == {"titled": 2, "Desk": 3, "a": 4, "Loads": 2, "b": 3, "d": 2}, out
        assert "c" not in out
    run(browsers, body, "view=V001&theme=" + theme)


@pytest.mark.parametrize("theme", THEMES)
def test_the_provenance_sutra_and_connector_are_links_when_the_host_gives_addresses(browsers, theme):
    async def body(pg):
        prov = panel("built", "provenance", {"fields": [{"label": "Layout", "text": "Sutra all-panels-showcase v1 + inference"}, {"label": "Fingerprint", "text": "5d4c…c909"},
                                                          {"label": "Source", "text": "studio sample JSON, gen 0"}]})
        await paint(pg, [prov])
        got = await ev(pg, "[...R.querySelectorAll('[data-panel=built] dd')].map((d) => [d.textContent, d.querySelectorAll('a').length])")
        assert got == [["Sutra all-panels-showcase v1 + inference", 0], ["5d4c…c909", 0], ["studio sample JSON, gen 0", 0]], got      # no hook: the words
        await pg.evaluate("""([panels]) => { const H = window.__harness, v = JSON.parse(JSON.stringify(H.vectors.views.find((x) => x.id === 'V001').view)); v.contract = '1.5'; v.panels = panels; v.strip = [];
            return H.paint(v, { links: Object.assign({}, H.options.links, { sutra: (n, ver) => '/studio?sutra=' + n + '%40' + ver, connector: (name) => '/admin/connectors/' + encodeURIComponent(name) }) }); }""", [[prov]])
        await frame(pg)
        got = await ev(pg, "[...R.querySelectorAll('[data-panel=built] dd')].map((d) => [d.textContent, [...d.querySelectorAll('a')].map((a) => [a.getAttribute('href'), a.textContent, a.title])])")
        assert got[0] == ["Sutra all-panels-showcase v1 + inference", [["/studio?sutra=all-panels-showcase%401", "all-panels-showcase v1", "Open this Sutra in the designer"]]], got
        assert got[2] == ["studio sample JSON, gen 0", [["/admin/connectors/studio%20sample%20JSON", "studio sample JSON", "Open this connector's page"]]] and got[1][1] == [], got
    run(browsers, body, "view=V001&theme=" + theme)


@pytest.mark.parametrize("theme", ["light", "dark"])
def test_an_entity_link_on_another_origin_opens_in_a_new_tab_and_one_on_this_origin_stays(browsers, theme):
    async def body(pg):
        near = {"kind": "trade", "id": "T-1", "mnemonic": None}
        far = {"kind": "counterparty", "id": "C-9", "mnemonic": None}
        await pg.evaluate("(t) => document.documentElement.setAttribute('data-theme', t)", theme)
        view = panel("ents", "kv", {"fields": [{"label": "Trade", "text": "T-1", "link": near}, {"label": "Party", "text": "C-9", "link": far}]})
        await pg.evaluate("""([panels]) => { const H = window.__harness, v = JSON.parse(JSON.stringify(H.vectors.views.find((x) => x.id === 'V001').view)); v.panels = panels; v.strip = [];
            const o = location.origin;
            return H.paint(v, { links: Object.assign({}, H.options.links, { href: (l) => l.kind === 'trade' ? o + '/open/' + l.id : 'https://other.example:9443/open/' + l.id }) }); }""", [[view]])
        await frame(pg)
        got = await ev(pg, "[...R.querySelectorAll('[data-panel=ents] a.dv-link')].map((a) => [a.textContent, a.getAttribute('href'), a.getAttribute('target'), a.getAttribute('rel'), getComputedStyle(a).color])")
        assert [g[:4] for g in got] == [["T-1", "%s/open/T-1" % ORIGIN, None, None], ["C-9", "https://other.example:9443/open/C-9", "_blank", "noopener noreferrer"]], got
        assert all(g[4] for g in got)
    run(browsers, body, "view=V001")


@pytest.mark.parametrize("theme", THEMES)
def test_a_panels_code_and_key_read_as_one_phrase_and_the_title_says_with(browsers, theme):
    async def body(pg):
        both, only = kv("both", code="CRV", key="F4"), kv("only", code="TRD")
        await paint(pg, [both, only], None, {"title": {"pill": "Trade", "id": "CFT-77120", "with": {"text": "Summit Clearing LLC"}}})
        got = await ev(pg, """[R.querySelector('[data-panel=both] .dv-panel-tags').innerText.replace(/\\s+/g, ' ').trim(), R.querySelector('[data-panel=only] .dv-panel-tags').innerText.trim(),
          R.querySelectorAll('[data-panel=only] .dv-sep').length, R.querySelector('[data-panel=both] .dv-sep').getAttribute('aria-hidden'), R.querySelector('.dv-title').innerText.replace(/\\s+/g, ' ').trim()]""")
        assert got == ["CRV · F4", "TRD", 0, "true", "Trade CFT-77120 with Summit Clearing LLC"], got
        await paint(pg, [kv("a")], None, {"title": {"pill": "Trade", "id": "X-1", "with": {"label": "against", "text": "Bank"}}})
        assert await ev(pg, "R.querySelector('.dv-with-label').textContent") == "against"
    run(browsers, body, "view=V001&theme=" + theme)
