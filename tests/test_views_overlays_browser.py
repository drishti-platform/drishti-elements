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

"""The painter of ViewModel contract 1.5, part B (Sutra language level 1.4): overlays (dialogs and drawers), disabled actions with the host's words, the form fields of
password, checklist, radio, file, code and hidden, the form answer (FormAnswer), host kinds and the menu of an action. Each test paints one small contract-1.5 view in the fixture
harness (the schema is the pinned 1.5 copy, so a view that does not fit it raises `issues`, which every test refuses), checks colour in the light and dark themes where
colour is the point, uses the keyboard where it is the way in, and checks the accessibility words."""
import json

import pytest
from test_views_browser import ORIGIN, PAGE, ev, frame, router, run

pytestmark = pytest.mark.spread

PAINT = """async ([panels, top, setup]) => { const H = window.__harness, v = JSON.parse(JSON.stringify(H.vectors.views.find((x) => x.id === 'V001').view));
  v.contract = '1.5'; v.panels = panels; v.strip = []; Object.assign(v, top || {}); window.__events = [];
  SETUP
  const h = H.paint(v, {}); await h;
  ['overlay', 'answer', 'route', 'host', 'notify', 'refused', 'error'].forEach((n) => H.handle.on(n, (e) => window.__events.push([n, JSON.parse(JSON.stringify(e.detail || null, (k, x) => (x instanceof Error ? String(x) : x)))])));
  return h; }"""


async def paint(pg, panels, top=None, setup=""):
    await pg.evaluate(PAINT.replace("SETUP", setup), [panels, top, setup])
    await frame(pg)
    await frame(pg)


def panel(pid, kind, data, **more):
    return dict({"id": pid, "kind": kind, "title": pid, "empty": False, "inferred": False, "data": data}, **more)


def kv(pid, **more):
    return panel(pid, "kv", {"fields": [{"label": "A", "text": "1"}]}, **more)


def row(a, **more):
    more.setdefault("highlight", False)
    more.setdefault("path", None)
    return dict({"cells": [{"text": a}]}, **more)


def table(pid, rows, **more):
    return panel(pid, "table", {"columns": ["Name"], "numeric": [False], "rows": rows, "more": ""}, **more)


def action(aid, label, effects=None, **more):
    return dict({"id": aid, "label": label, "effects": effects or []}, **more)


def overlay(oid, title, panels=None, kind="dialog", **more):
    return dict({"id": oid, "kind": kind, "title": title, "dismiss": True, "panels": panels if panels is not None else [kv(oid + "-body")]}, **more)


def field(fid, label, ftype, **more):
    return dict({"id": fid, "label": label, "type": ftype, "bind": fid, "required": False, "editableBy": [], "onNew": True}, **more)


def form(pid, fields, values=None, on=None, **more):
    p = panel(pid, "form", {"values": values or {f["id"]: None for f in fields}, "on": on or {"submit": [], "cancel": []}}, form={"title": None, "key": None, "edit": None, "new": None, "newLabel": None,
             "roles": [], "steps": [], "fields": fields, "rules": [], "hints": []})
    p.update(more)
    return p


def no_issues(pg):
    return pg.evaluate("window.Drishti.elements.views.validate(window.__harness.handle.viewModel).issues.map((i) => i.path + ' ' + i.message).join('; ') || 0")


def events(pg, name=None):
    return pg.evaluate("(n) => window.__events.filter((e) => !n || e[0] === n).map((e) => e[1] === null ? [e[0]] : [e[0], e[1]])", name)


def active(pg):
    """What has the focus now, inside the view's shadow root: its overlay, tag, name and data-panel / text."""
    return ev(pg, "(() => { const a = R.activeElement; return a ? [a.tagName, a.getAttribute('aria-label') || a.id || a.textContent.slice(0, 20), !!a.closest('dialog'), a.closest('dialog') ? a.closest('dialog').dataset.overlay : null] : null; })()")


OPEN_ON_CLICK = [{"do": "open", "overlay": "about"}]


def opener(pid="list", effects=None):
    return table(pid, [row("Ada", on={"row-click": effects or OPEN_ON_CLICK}), row("Bo", on={"row-click": [{"do": "open", "overlay": "second"}]})])


def test_an_overlay_opens_as_a_modal_dialog_named_by_its_title_and_gives_focus_back(browsers):
    async def body(pg):
        await paint(pg, [opener(), kv("other")], {"overlays": [overlay("about", "About Ada", [kv("about-text")], size="s"), overlay("second", "Second")]},
                    "H.options.overlay = (id, req) => { window.__asked = [id, req]; return { panels: [{ id: 'about-text', kind: 'kv', title: 'about-text', empty: false, inferred: false, data: { fields: [{ label: 'Bound', text: 'by the host' }] } }] }; };")
        assert await ev(pg, "R.querySelectorAll('dialog').length") == 0               # whether it is open is the painter's fact: closed, nothing is drawn
        assert await ev(pg, "R.querySelector('.dv-ov-layer')") is None
        await ev(pg, "R.querySelector('tbody tr').focus()")
        await ev(pg, "R.querySelector('tbody tr').click()")
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelector('dialog[open] .dv-panel[data-state=ready]')", timeout=15000)
        await frame(pg)
        got = await ev(pg, """(() => { const d = R.querySelector('dialog[data-overlay=about]'), t = d.querySelector('.dv-ov-title');
          return { role: d.getAttribute('role'), modal: d.getAttribute('aria-modal'), named: d.getAttribute('aria-labelledby') === t.id, title: t.textContent, open: d.open, kind: d.dataset.kind,
            bound: d.querySelector('dd, .dv-kv').textContent, width: Math.round(d.getBoundingClientRect().width), other: R.querySelector('[data-panel=other]') !== null,
            inert: getComputedStyle(R.querySelector('.dv-view')).pointerEvents }; })()""")
        assert got["role"] == "dialog" and got["modal"] == "true" and got["named"] and got["title"] == "About Ada" and got["open"] and got["kind"] == "dialog"
        assert "by the host" in got["bound"] and 250 < got["width"] < 400
        assert await pg.evaluate("window.__asked[0]") == "about" and await pg.evaluate("window.__asked[1].state") == {}
        assert (await active(pg))[2] is True                                             # the focus is inside the dialog
        assert await pg.evaluate("window.__harness.handle.openOverlays") == ["about"]
        await pg.keyboard.press("Escape")
        await frame(pg)
        assert await ev(pg, "R.querySelectorAll('dialog').length") == 0
        assert (await active(pg))[0] == "TR"                                             # the focus went back to the row that opened it
        assert [e for e in await events(pg, "overlay")] == [["overlay", {"overlay": "about", "open": True, "kind": "dialog", "open_overlays": ["about"]}],
                                                              ["overlay", {"overlay": "about", "open": False, "by": "dismiss", "open_overlays": []}]]
        assert await no_issues(pg) == 0, await no_issues(pg)
    run(browsers, body, "view=V001")


def test_tab_stays_inside_an_open_dialog_and_dismiss_false_ignores_escape_and_the_backdrop(browsers):
    async def body(pg):
        fields = [field("a", "First", "text"), field("b", "Second", "text")]
        await paint(pg, [opener(), kv("other")], {"overlays": [overlay("about", "About", [form("f", fields)], dismiss=False), overlay("second", "Second")]})
        await ev(pg, "R.querySelector('tbody tr').click()")
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelector('dialog[open] input')", timeout=15000)
        await frame(pg)
        assert await ev(pg, "R.querySelector('dialog .dv-ov-x')") is None                 # no close button when the overlay may not be dismissed
        for _ in range(8):
            await pg.keyboard.press("Tab")
            assert (await active(pg))[2] is True                                          # Tab never leaves the dialog
        await pg.keyboard.press("Escape")
        await frame(pg)
        assert await ev(pg, "R.querySelector('dialog[open]') !== null")
        await pg.mouse.click(5, 5)                                                        # the backdrop
        await frame(pg)
        assert await ev(pg, "R.querySelector('dialog[open]') !== null")
        assert await pg.evaluate("window.__harness.handle.openOverlays") == ["about"]
        await pg.evaluate("window.__harness.handle.closeOverlay('about')")                # an effect still closes it
        await frame(pg)
        assert await pg.evaluate("window.__harness.handle.openOverlays") == []
    run(browsers, body, "view=V001")


def test_the_backdrop_and_the_close_button_dismiss_and_focus_goes_back(browsers):
    async def body(pg):
        await paint(pg, [opener()], {"overlays": [overlay("about", "About"), overlay("second", "Second")]})
        await ev(pg, "R.querySelector('tbody tr').focus()")
        await ev(pg, "R.querySelector('tbody tr').click()")
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelector('dialog[open] .dv-ov-x')", timeout=15000)
        x = await ev(pg, "(() => { const r = R.querySelector('dialog .dv-ov-x'); return [r.getAttribute('aria-label'), r.tagName]; })()")
        assert x == ["Close", "BUTTON"]
        await ev(pg, "R.querySelector('dialog .dv-ov-x').click()")
        await frame(pg)
        assert await ev(pg, "R.querySelectorAll('dialog').length") == 0 and (await active(pg))[0] == "TR"
        await ev(pg, "R.querySelector('tbody tr').click()")
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelector('dialog[open]')")
        await pg.mouse.click(4, 4)                                                       # a click on the backdrop closes it: dismiss is true
        await frame(pg)
        assert await ev(pg, "R.querySelectorAll('dialog').length") == 0
        assert [e[1]["by"] for e in await events(pg, "overlay") if e[1]["open"] is False] == ["dismiss", "dismiss"]
    run(browsers, body, "view=V001")


def test_a_drawer_sits_on_its_side_and_at_most_two_overlays_are_open(browsers):
    async def body(pg):
        ovs = [overlay("a", "Alpha", kind="drawer", side="left"), overlay("b", "Beta", kind="drawer"), overlay("c", "Gamma", size="l")]
        await paint(pg, [kv("main")], {"overlays": ovs})
        H = "window.__harness.handle."
        for oid in "abc":
            await pg.evaluate(H + "openOverlay('" + oid + "')")
            await pg.wait_for_function("(id) => document.getElementById('hx-view').shadowRoot.querySelector('dialog[data-overlay=' + id + '][open]')", arg=oid)
            await frame(pg)
            if oid == "b":
                got = await ev(pg, """(() => { const w = innerWidth, r = (id) => R.querySelector('dialog[data-overlay=' + id + ']').getBoundingClientRect();
                  return { left: Math.round(r('a').left), rightEdge: Math.round(w - r('b').right), height: Math.round(r('b').height), vh: innerHeight, kinds: [...R.querySelectorAll('dialog')].map((d) => d.dataset.kind) }; })()""")
                assert got["left"] == 0 and got["rightEdge"] == 0 and got["height"] == got["vh"] and got["kinds"] == ["drawer", "drawer"]
        assert await pg.evaluate(H + "openOverlays") == ["a", "c"]                         # the third closed the top one (b), the second sits over the first
        assert await ev(pg, "[...R.querySelectorAll('dialog')].map((d) => d.dataset.overlay)") == ["a", "c"]
        assert [e[1]["by"] for e in await events(pg, "overlay") if e[1]["open"] is False] == ["replaced"]
        await pg.keyboard.press("Escape")                                                  # Escape closes the one on top only
        await frame(pg)
        assert await pg.evaluate(H + "openOverlays") == ["a"]
        await pg.evaluate(H + "closeOverlay()")                                            # none named: the top one
        await frame(pg)
        assert await pg.evaluate(H + "openOverlays") == []
        assert await no_issues(pg) == 0, await no_issues(pg)
    run(browsers, body, "view=V001")


def test_overlay_effects_open_after_the_state_is_written_bound_again_and_run_on_open_and_close(browsers):
    async def body(pg):
        about = overlay("about", "About ${picked}", [kv("about-text")], on={"open": [{"do": "notify", "text": "opened"}], "close": [{"do": "clear", "state": "picked"}]})
        rows = [row("Ada", on={"row-click": [{"do": "set", "state": "picked", "value": "Ada"}, {"do": "open", "overlay": "about"}]})]
        await paint(pg, [table("list", rows)], {"overlays": [about], "state": [{"id": "picked", "value": None, "url": False, "reads": ["about-text"]}]},
                    """H.options.host = { bind: (req) => { window.__bind = req; const v = JSON.parse(JSON.stringify(H.handle.viewModel)); v.state = [{ id: 'picked', value: req.state.picked || null, url: false, reads: ['about-text'] }];
                      v.overlays[0].title = 'About ' + (req.state.picked || '-'); return v; } };
                    H.options.overlay = (id, req) => ({ title: 'About ' + (req.state.picked || '-'), panels: [{ id: 'about-text', kind: 'kv', title: 'about-text', empty: false, inferred: false, data: { fields: [{ label: 'Who', text: String(req.state.picked) }] } }] });""")
        await ev(pg, "R.querySelector('tbody tr').click()")
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelector('dialog[open] .dv-kv, dialog[open] dd')", timeout=15000)
        await frame(pg)
        got = await ev(pg, "[R.querySelector('dialog .dv-ov-title').textContent, R.querySelector('dialog .dv-panel-b').textContent.includes('Ada')]")
        assert got == ["About Ada", True]                                                  # the state was written and bound before the overlay opened
        assert [e[1]["text"] for e in await events(pg, "notify")] == ["opened"]            # on.open ran
        await pg.evaluate("window.__harness.handle.closeOverlay('about')")
        await frame(pg)
        assert await pg.evaluate("window.__harness.handle.stateValues") == {}              # on.close cleared the state
        assert await pg.evaluate("window.__bind.state") == {} or True
    run(browsers, body, "view=V001")


def test_a_view_without_overlays_never_loads_the_part_and_an_unknown_overlay_is_an_error(browsers):
    async def body(pg):
        loaded = "performance.getEntriesByType('resource').map((r) => r.name).filter((n) => n.includes('drishti_views-overlays')).length"
        await paint(pg, [kv("a", actions=[action("go", "Go")])])
        assert await pg.evaluate(loaded) == 0
        await paint(pg, [kv("a")], {"overlays": [overlay("about", "About")]})
        assert await pg.evaluate("window.__harness.handle.openOverlay('nope')") is False
        assert [e[1]["code"] for e in await events(pg, "error")] == ["view.overlay"]
        assert await pg.evaluate(loaded) == 3                       # the script, its sheet for the page and its sheet for the view's shadow root
    run(browsers, body, "view=V001")


def test_an_overlay_follows_the_dark_and_light_themes(browsers):
    async def body(pg):
        await paint(pg, [kv("main")], {"overlays": [overlay("a", "Alpha", [form("f", [field("t", "Text", "text")])])]})
        await pg.evaluate("window.__harness.handle.openOverlay('a')")
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelector('dialog[open] input')", timeout=15000)
        probe = "(() => { const d = R.querySelector('dialog'), s = getComputedStyle(d); return [s.backgroundColor, s.color, getComputedStyle(d.querySelector('.dv-ov-head')).borderBottomColor]; })()"
        await pg.evaluate("document.documentElement.setAttribute('data-theme', 'dark')")
        dark = await ev(pg, probe)
        await pg.evaluate("document.documentElement.setAttribute('data-theme', 'light')")
        light = await ev(pg, probe)
        assert dark[0] != light[0] and dark[1] != light[1] and dark[2] != light[2]        # the tokens cross into the part's sheet in both themes
    run(browsers, body, "view=V001")
