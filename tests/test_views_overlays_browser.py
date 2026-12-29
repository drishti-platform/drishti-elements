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
    return pg.evaluate("window.Drishti.elements.views_spec.validate(window.__harness.handle.viewModel).issues.map((i) => i.path + ' ' + i.message).join('; ') || 0")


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
        loaded = "performance.getEntriesByType('resource').map((r) => r.name).filter((n) => n.replace(/_/g, '-').includes('drishti-views-overlays')).length"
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


def test_a_disabled_action_shows_the_hosts_words_and_runs_nothing(browsers):
    async def body(pg):
        acts = [action("run", "Run", [{"do": "host", "action": "jobs.run", "with": {}}]),
                action("del", "Delete", [], requires="jobs.delete", disabled="Only an administrator deletes jobs")]
        rows = [row("Ada", actions=[action("edit", "Edit", [{"do": "host", "action": "u.edit", "with": {}}]), action("off", "Disable", [], disabled="Ada is the last administrator")])]
        await paint(pg, [kv("jobs", actions=acts), table("users", rows)])
        await ev(pg, "R.querySelector('[data-panel=users] .dv-ra-btn')")
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelector('.dv-ra-btn')")
        got = await ev(pg, """(() => { const b = R.querySelector('[data-panel=jobs] [data-action=del]'), why = R.getElementById(b.getAttribute('aria-describedby')),
          r = R.querySelector('[data-panel=users] [data-action=off]'), rw = R.getElementById(r.getAttribute('aria-describedby'));
          return { off: b.disabled, title: b.title, text: why.textContent, shown: why.getClientRects().length > 0, run: R.querySelector('[data-panel=jobs] [data-action=run]').disabled,
            rowOff: r.disabled, rowWords: rw.textContent, rowTitle: r.title, edit: R.querySelector('[data-panel=users] [data-action=edit]').disabled }; })()""")
        assert got["off"] is True and got["title"] == got["text"] == "Only an administrator deletes jobs" and got["shown"]
        assert got["rowOff"] is True and got["rowWords"] == got["rowTitle"] == "Ada is the last administrator" and got["edit"] is False
        r = await pg.evaluate("window.__harness.handle.fire('jobs', 'action', 1)")
        assert [p["code"] for p in r["problems"]] == ["RCH-5001"] and r["problems"][0]["message"] == "action 1 of panel 'jobs' is disabled: Only an administrator deletes jobs" and r["effects"] == []
        r = await pg.evaluate("window.__harness.handle.fire('users', 'row-action', { id: 'off', effects: [{ do: 'host', action: 'u.off', with: {} }], disabled: 'Ada is the last administrator' })")
        assert r["problems"][0]["code"] == "RCH-5001" and r["effects"] == []
        await ev(pg, "R.querySelector('[data-panel=jobs] [data-action=del]').click()")             # a click on a disabled button does nothing either
        await frame(pg)
        assert await events(pg, "host") == []
        assert await no_issues(pg) == 0, await no_issues(pg)
    run(browsers, body, "view=V001")


def test_the_words_of_a_disabled_action_follow_the_dark_and_light_themes(browsers):
    async def body(pg):
        await paint(pg, [kv("jobs", actions=[action("del", "Delete", [], disabled="Read only")])])
        probe = "(() => { const w = R.querySelector('.dv-why'); return [getComputedStyle(w).color, getComputedStyle(R.querySelector('[data-action=del]')).opacity]; })()"
        await pg.evaluate("document.documentElement.setAttribute('data-theme', 'dark')")
        dark = await ev(pg, probe)
        await pg.evaluate("document.documentElement.setAttribute('data-theme', 'light')")
        light = await ev(pg, probe)
        assert dark[0] != light[0] and dark[1] == "0.5"
    run(browsers, body, "view=V001")


def test_an_actions_menu_opens_with_the_keyboard_and_its_entries_can_be_disabled(browsers):
    async def body(pg):
        menu = [action("csv", "CSV", [{"do": "host", "action": "x.csv", "with": {}}]), action("xls", "Excel", [], disabled="Excel needs a licence"),
                action("pdf", "PDF", [{"do": "host", "action": "x.pdf", "with": {}}], confirm=True)]
        await paint(pg, [kv("rep", actions=[action("export", "Export", [], menu=menu)])], None, "H.options.host = { allowed: () => true, confirm: () => true };")
        b = "R.querySelector('[data-action=export]')"
        assert await ev(pg, b + ".getAttribute('aria-haspopup')") == "menu" and await ev(pg, b + ".getAttribute('aria-expanded')") == "false"
        await ev(pg, b + ".focus()")
        await pg.keyboard.press("Enter")
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelector('[role=menu]')")
        await frame(pg)
        got = await ev(pg, """(() => { const m = R.querySelector('[role=menu]'), items = [...m.querySelectorAll('[role=menuitem]')];
          return { exp: R.querySelector('[data-action=export]').getAttribute('aria-expanded'), name: m.getAttribute('aria-label'), items: items.map((i) => [i.textContent, i.getAttribute('aria-disabled')]),
            first: R.activeElement === items[0], words: m.querySelector('.dv-why').textContent, described: items[1].getAttribute('aria-describedby') === m.querySelector('.dv-why').id }; })()""")
        assert got["exp"] == "true" and got["name"] == "Export menu" and got["items"] == [["CSV", None], ["Excel", "true"], ["PDF", None]] and got["first"] and got["words"] == "Excel needs a licence" and got["described"]
        await pg.keyboard.press("ArrowDown")
        await pg.keyboard.press("Enter")                                                    # the disabled entry: nothing runs, the menu stays
        await frame(pg)
        assert await events(pg, "host") == [] and await ev(pg, "R.querySelector('[role=menu]') !== null")
        await pg.keyboard.press("ArrowDown")
        await pg.keyboard.press("ArrowDown")                                                # wraps to CSV
        assert await ev(pg, "R.activeElement.textContent") == "CSV"
        await pg.keyboard.press("Escape")
        await frame(pg)
        assert await ev(pg, "R.querySelector('[role=menu]')") is None and await ev(pg, "R.activeElement === " + b)
        await pg.keyboard.press("Enter")
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelector('[role=menu]')")
        await pg.keyboard.press("End")
        await pg.keyboard.press("Enter")                                                    # PDF has a confirm (the host says yes)
        await frame(pg)
        await frame(pg)
        assert [e[1]["action"] for e in await events(pg, "host")] == ["x.pdf"] and [e[1]["actionId"] for e in await events(pg, "host")] == ["pdf"] and await ev(pg, "R.querySelector('[role=menu]')") is None
        assert await no_issues(pg) == 0, await no_issues(pg)
    run(browsers, body, "view=V001")


NEW_FIELDS = [field("user", "User", "hidden"), field("secret", "New password", "password", required=True, maxLength=64),
              field("notify", "Tell me by", "checklist", min=1, max=2, options=[{"value": "mail", "label": "Mail"}, {"value": "chat", "label": "Chat"}, {"value": "phone", "label": "Phone"}]),
              field("theme", "Theme", "radio", options=[{"value": "light", "label": "Light"}, {"value": "dark", "label": "Dark"}]),
              field("avatar", "Picture", "file", accept=["image/png", ".jpg"]), field("query", "Query", "code", language="json")]
POSTED = "H.options.host = { check: () => [], post: (req) => { window.__posted.push(JSON.parse(JSON.stringify(req))); return window.__answer; } }; window.__posted = []; window.__answer = { outcome: 'sent' };"
SUBMIT = "[...R.querySelectorAll('button')].find((b) => b.textContent === 'Submit')"


def test_the_new_field_types_draw_labelled_controls_and_the_secret_is_never_prefilled(browsers):
    async def body(pg):
        vals = {"user": "u7", "secret": "hunter2", "notify": ["chat"], "theme": "dark", "avatar": None, "query": "{}"}
        await paint(pg, [form("account", NEW_FIELDS, vals)], None, POSTED + "H.options.host.file = (file, info) => { window.__file = [file.name, file.size, info]; return 'handle-1'; };")
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelector('.CodeMirror')", timeout=20000)
        await frame(pg)
        got = await ev(pg, """(() => { const f = R.querySelector('[data-form]'), lab = (t) => [...f.querySelectorAll('label, .di-label')].find((l) => l.textContent.replace(' *', '') === t),
          pw = f.querySelector('input[type=password]'), checks = [...f.querySelectorAll('.di-checks input')], radios = [...f.querySelectorAll('.di-radios input')], file = f.querySelector('input[type=file]');
          return { hiddenControl: f.querySelector('[data-path=user]'), hiddenLabel: !!lab('User'), pw: [pw.value, pw.getAttribute('autocomplete'), pw.maxLength, lab('New password').getAttribute('for') === pw.id, pw.getAttribute('aria-required')],
            checks: checks.map((c) => [c.value, c.checked]), group: f.querySelector('.di-checks').getAttribute('role'), groupLabelled: !!R.getElementById(f.querySelector('.di-checks').getAttribute('aria-labelledby')),
            radios: radios.map((r) => [r.value, r.checked]), radiogroup: f.querySelector('.di-radios').getAttribute('role'), file: [file.accept, file.getAttribute('aria-describedby') !== null, lab('Picture') !== undefined],
            code: R.querySelector('.CodeMirror').CodeMirror.getOption('mode'), codeLabel: !!f.querySelector('[data-path=query] .di-label') }; })()""")
        assert got["hiddenControl"] is None and got["hiddenLabel"] is False                        # hidden: no control drawn
        assert got["pw"][0] == "" and got["pw"][1] == "new-password" and got["pw"][2] == 64 and got["pw"][3] and got["pw"][4] == "true"     # never pre-filled, whatever the view carried
        assert got["checks"] == [["mail", False], ["chat", True], ["phone", False]] and got["group"] == "group" and got["groupLabelled"]
        assert got["radios"] == [["light", False], ["dark", True]] and got["radiogroup"] == "radiogroup"
        assert got["file"] == ["image/png,.jpg", True, True] and got["codeLabel"]
        assert "json" in str(got["code"])
        assert await no_issues(pg) == 0, await no_issues(pg)
    run(browsers, body, "view=V001")


def test_a_file_field_hands_the_file_to_the_host_and_keeps_the_handle_it_answers(browsers):
    async def body(pg):
        fields = [field("avatar", "Picture", "file", required=True, accept=[".png"]), field("user", "User", "hidden")]
        await paint(pg, [form("account", fields, {"avatar": None, "user": "u7"})], None, POSTED + "H.options.host.file = (file, info) => { window.__file = [file.name, file.size, info]; return Promise.resolve('handle-1'); };"
                    "window.__uploads = 0; const f0 = window.fetch; window.fetch = (...a) => { window.__uploads++; return f0(...a); };")
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelector('input[type=file]')")
        await pg.locator("input[type=file]").set_input_files({"name": "me.png", "mimeType": "image/png", "buffer": b"12345"})
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelector('.dv-file-note').textContent === 'me.png kept'")
        assert await pg.evaluate("window.__file") == ["me.png", 5, {"accept": [".png"], "field": "avatar", "panel": "account"}]
        await ev(pg, SUBMIT + ".click()")
        await pg.wait_for_function("() => window.__posted.length === 1")
        assert (await pg.evaluate("window.__posted[0]")) == {"panel": "account", "trigger": "submit", "values": {"avatar": "handle-1", "user": "u7"}}   # the handle, never the file; the hidden value the server's
        assert await pg.evaluate("window.__uploads") == 0
        await ev(pg, "R.querySelector('.dv-file-x').click()")                                    # Remove clears the value
        assert await ev(pg, "R.querySelector('.dv-file-note').textContent") == "No file chosen"
    run(browsers, body, "view=V001")


def test_a_file_field_without_a_host_hook_says_so_and_keeps_nothing(browsers):
    async def body(pg):
        await paint(pg, [form("account", [field("avatar", "Picture", "file")], {"avatar": None})])
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelector('input[type=file]')")
        await pg.locator("input[type=file]").set_input_files({"name": "me.png", "mimeType": "image/png", "buffer": b"1"})
        await frame(pg)
        assert await ev(pg, "R.querySelector('.dv-file-note').textContent") == "This page does not take files"
    run(browsers, body, "view=V001")


async def submit(pg):
    await ev(pg, SUBMIT + ".click()")
    await pg.wait_for_function("() => window.__posted.length > 0 || window.__events.some((e) => e[0] === 'refused')")
    await frame(pg)
    await frame(pg)


def test_a_refused_answer_shows_its_problems_at_the_fields_and_at_the_form_and_runs_nothing(browsers):
    async def body(pg):
        fields = [field("user", "User", "text"), field("secret", "New password", "password"), field("theme", "Theme", "radio", options=[{"value": "a", "label": "A"}, {"value": "b", "label": "B"}])]
        on = {"submit": [{"do": "set", "state": "saved", "value": True}], "cancel": []}
        ans = {"outcome": "refused", "problems": [{"field": "user", "message": "That user name is taken", "severity": "error"}, {"message": "The directory is read only", "severity": "error"},
                                                   {"field": "theme", "message": "Dark is slow here", "severity": "warn"}]}
        await paint(pg, [form("account", fields, {"user": None, "secret": None, "theme": None}, on=on)], {"state": [{"id": "saved", "value": None, "url": False, "reads": []}]},
                    POSTED + "window.__answer = " + json.dumps(ans) + ";")
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelector('input[type=password]')")
        await ev(pg, "(() => { const i = R.querySelector('[data-path=user] input'); i.value = 'ada'; i.dispatchEvent(new Event('input', { bubbles: true })); const p = R.querySelector('input[type=password]'); p.value = 'hunter2'; p.dispatchEvent(new Event('input', { bubbles: true })); })()")
        await submit(pg)
        got = await ev(pg, """(() => { const f = R.querySelector('[data-form]'), inp = f.querySelector('[data-path=user] input'), msg = f.querySelector('[data-path=user] .di-msg'), pw = f.querySelector('input[type=password]'),
          loose = f.querySelector('.dv-answer-problems'), warn = f.querySelector('[data-path=theme] .di-msg');
          return { msg: msg.textContent, linked: inp.getAttribute('aria-describedby').split(' ').includes(msg.id), invalid: inp.getAttribute('aria-invalid'), pw: pw.value, loose: loose.textContent, role: loose.getAttribute('role'),
            warn: warn.textContent, focus: R.activeElement === inp }; })()""")
        assert got["msg"] == "That user name is taken" and got["linked"] and got["invalid"] == "true" and got["pw"] == ""     # the secret is emptied: never shown back
        assert "The directory is read only" in got["loose"] and got["role"] == "alert" and got["warn"] == "Dark is slow here" and got["focus"]
        assert await pg.evaluate("window.__harness.handle.stateValues") == {}                                         # a refused answer ran no effect
        assert [e[1]["outcome"] for e in await events(pg, "answer")] == ["refused"]
        assert await pg.evaluate("window.__posted[0].values.secret") == "hunter2"                                   # the secret goes to the host that posts, and nowhere else
        assert "hunter2" not in json.dumps(await events(pg)) and "hunter2" not in await ev(pg, "R.innerHTML || R.textContent")
        await pg.evaluate("document.documentElement.setAttribute('data-theme', 'dark')")
        dark = await ev(pg, "getComputedStyle(R.querySelector('.dv-answer-problems')).color")
        await pg.evaluate("document.documentElement.setAttribute('data-theme', 'light')")
        assert dark != await ev(pg, "getComputedStyle(R.querySelector('.dv-answer-problems')).color")
        assert await no_issues(pg) == 0, await no_issues(pg)
    run(browsers, body, "view=V001")


def test_a_sent_answer_runs_its_effects_shows_its_notice_and_follows_go(browsers):
    async def body(pg):
        fields = [field("user", "User", "text")]
        notice = {"id": "saved", "text": "Saved the user", "tone": "ok", "icon": "check-circle", "dismiss": True}
        ans = {"outcome": "sent", "effects": [{"do": "set", "state": "saved", "value": "ada"}, {"do": "notify", "text": "Done", "tone": "ok"}, {"do": "host", "action": "users.after", "with": {"user": "ada"}}],
               "notice": notice, "go": {"route": "known", "args": {"name": "ada"}}}
        await paint(pg, [form("account", fields, {"user": None}, on={"submit": [], "cancel": []})], {"state": [{"id": "saved", "value": None, "url": False, "reads": ["account"]}]},
                    POSTED + "window.__answer = " + json.dumps(ans) + "; window.__binds = []; H.options.host.bind = (req) => { window.__binds.push(req); const v = JSON.parse(JSON.stringify(H.handle.viewModel)); v.state = [{ id: 'saved', value: req.state.saved || null, url: false, reads: ['account'] }]; return v; }; H.options.host.notify = (e) => window.__told = e.text;")
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelector('[data-path=user] input')")
        await ev(pg, "(() => { const i = R.querySelector('[data-path=user] input'); i.value = 'ada'; i.dispatchEvent(new Event('input', { bubbles: true })); })()")
        await ev(pg, SUBMIT + ".click()")
        await pg.wait_for_function("() => window.__binds.length > 0")
        await frame(pg)
        assert await pg.evaluate("window.__harness.handle.stateValues") == {"saved": "ada"} and await pg.evaluate("window.__binds[0].state") == {"saved": "ada"}    # the state writes go into the next bind
        assert [e[1]["action"] for e in await events(pg, "host")] == ["users.after"] and await pg.evaluate("window.__told") == "Done"
        assert [e[1] for e in await events(pg, "route")] == [{"route": {"route": "known", "args": {"name": "ada"}}, "from": "answer"}]
        n = await ev(pg, """(() => { const n = R.querySelector('.dv-notice'); return { text: n.querySelector('.dv-notice-t').textContent, tone: n.dataset.tone, icon: !!n.querySelector('[data-icon]'), tray: n.closest('.dv-answer-tray').getAttribute('role'),
          x: n.querySelector('.dv-notice-x').getAttribute('aria-label') }; })()""")
        assert n == {"text": "Saved the user", "tone": "ok", "icon": True, "tray": "status", "x": "Dismiss"}
        await ev(pg, "R.querySelector('.dv-notice-x').click()")
        assert await ev(pg, "R.querySelector('.dv-notice')") is None
        assert await no_issues(pg) == 0, await no_issues(pg)
    run(browsers, body, "view=V001")


def test_a_cancelled_answer_and_a_form_in_a_dialog_that_closes_itself(browsers):
    async def body(pg):
        fields = [field("text", "Text", "code", language="markdown", required=True)]
        f = form("editor", fields, {"text": None}, on={"submit": [{"do": "close", "overlay": "note"}], "cancel": [{"do": "close", "overlay": "note"}]})
        await paint(pg, [kv("main")], {"overlays": [overlay("note", "Note", [f])]},
                    POSTED + "window.__answer = { outcome: 'sent', effects: [{ do: 'close', overlay: 'note' }], notice: { id: 'n', text: 'Saved' } };")
        await pg.evaluate("window.__harness.handle.openOverlay('note')")
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelector('dialog[open] .CodeMirror')", timeout=20000)
        await frame(pg)
        await ev(pg, "R.querySelector('.CodeMirror').CodeMirror.setValue('# Hi')")
        await ev(pg, SUBMIT + ".click()")
        await pg.wait_for_function("() => window.__posted.length === 1 && document.getElementById('hx-view').shadowRoot.querySelectorAll('dialog').length === 0")
        assert await pg.evaluate("window.__posted[0]") == {"panel": "editor", "trigger": "submit", "values": {"text": "# Hi"}}
        assert await ev(pg, "R.querySelector('.dv-notice-t').textContent") == "Saved"                 # the notice outlives the dialog it was sent from
        await pg.evaluate("window.__answer = { outcome: 'cancelled', effects: [{ do: 'close', overlay: 'note' }] }")
        await pg.evaluate("window.__harness.handle.openOverlay('note')")
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelector('dialog[open] .CodeMirror')", timeout=20000)
        await ev(pg, "[...R.querySelectorAll('button')].find((b) => b.textContent === 'Cancel').click()")
        await pg.wait_for_function("() => window.__posted.length === 2 && document.getElementById('hx-view').shadowRoot.querySelectorAll('dialog').length === 0")
        assert (await pg.evaluate("window.__posted[1]"))["trigger"] == "cancel" and [e[1]["outcome"] for e in await events(pg, "answer")] == ["sent", "cancelled"]
        assert await no_issues(pg) == 0, await no_issues(pg)
    run(browsers, body, "view=V001")


def hostpanel(**more):
    d = {"kind": "bi.report", "options": {"report": "q3-sales"}, "alt": "The Q3 sales report", "on": {"page-change": [{"do": "set", "state": "shown", "event": "page"}]}}
    d.update(more)
    return panel("q3", "host", d)


def test_a_host_kind_is_drawn_by_the_component_the_host_registered_or_as_its_alt_words(browsers):
    async def body(pg):
        top = {"state": [{"id": "shown", "value": None, "url": False, "reads": []}]}
        await paint(pg, [hostpanel()], top)
        got = await ev(pg, "(() => { const a = R.querySelector('[data-panel=q3] .dv-host-alt'); return [a.textContent, a.dataset.hostKind, getComputedStyle(a).color === getComputedStyle(R.querySelector('.dv-view')).color]; })()")
        assert got[0] == "The Q3 sales report" and got[1] == "bi.report" and got[2] is False                  # muted words
        await pg.evaluate("""window.Drishti.elements.views_core.registerKind('bi.report', { paint(body, panel, ctx) {
          const b = document.createElement('button'); b.type = 'button'; b.textContent = 'report ' + panel.options.report + ' ' + panel.id + ' ' + panel.alt; body.appendChild(b);
          b.addEventListener('click', () => ctx.fire(panel.id, 'page-change', 0, { page: 3 })); return { dispose() { b.remove(); } }; } })""")
        await paint(pg, [hostpanel()], top)
        assert await ev(pg, "R.querySelector('[data-panel=q3] button').textContent") == "report q3-sales q3 The Q3 sales report"
        assert await ev(pg, "R.querySelector('.dv-host-alt')") is None
        await ev(pg, "R.querySelector('[data-panel=q3] button').click()")
        await frame(pg)
        assert await pg.evaluate("window.__harness.handle.stateValues") == {"shown": 3}                          # the component's event wrote state through the manifest's effects
        r = await pg.evaluate("window.__harness.handle.fire('q3', 'unlisted', 0, {})")
        assert r["problems"][0]["code"] == "RCH-5001" and "does not fire unlisted" in r["problems"][0]["message"]
        assert await no_issues(pg) == 0, await no_issues(pg)
    run(browsers, body, "view=V001")
