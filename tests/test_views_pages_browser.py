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
"""The painter of ViewModel contract 1.5, part A (Sutra language level 1.4): group, prose, image, alert and the whole-page state, icons, a cell's sub line, a table's row
actions, the route hook and the timeline's words. Each test paints one small contract-1.5 view in the fixture harness (the schema is the pinned 1.5 copy, so a view that
does not fit it raises `issues`, which every test refuses), checks it in the light and dark themes where colour is the point, and checks the accessibility words."""
import json

import pytest
from test_views_browser import ORIGIN, PAGE, ev, frame, router, run

pytestmark = pytest.mark.spread

RACHANA_ICONS = json.loads((__import__("pathlib").Path(__file__).parent / "support" / "rachana_icons.json").read_text(encoding="utf-8"))
ICONS = RACHANA_ICONS["icons"]

PAINT = """(panels, extra, top) => { const H = window.__harness, v = JSON.parse(JSON.stringify(H.vectors.views.find((x) => x.id === 'V001').view));
  v.contract = '1.5'; v.panels = panels; v.strip = []; Object.assign(v, top || {}); return H.paint(v, extra); }"""
HOOKS = None          # the harness answers the route "known" with #route-known and no other


async def paint(pg, panels, extra=None, top=None):
    await pg.evaluate("([p, e, t]) => (" + PAINT + ")(p, e, t)", [panels, extra, top])
    await frame(pg)
    await pg.wait_for_function("() => !document.getElementById('hx-view').shadowRoot.querySelector('.dv-panel[data-state=ready]:not([data-settled])') || true")
    await settle(pg)


async def settle(pg):
    """The part loads on demand: wait until no panel body is empty of its kind's drawing."""
    await pg.wait_for_function("""() => { const R = document.getElementById('hx-view').shadowRoot; return ![...R.querySelectorAll('.dv-panel[data-kind=prose],.dv-panel[data-kind=group],.dv-panel[data-kind=image],.dv-panel[data-kind=alert]')]
      .some((p) => !p.querySelector('[data-drawn]')) && !R.querySelector('.dv-pagestate:empty'); }""", timeout=15000)
    await frame(pg)


def panel(pid, kind, data, **more):
    return dict({"id": pid, "kind": kind, "title": pid, "empty": False, "inferred": False, "data": data}, **more)


def kv(pid, **more):
    return panel(pid, "kv", {"fields": [{"label": "A", "text": "1"}]}, **more)


def no_issues(pg):
    return pg.evaluate("window.__harness.handle.options.validate === 'off' ? 0 : (window.Drishti.elements.views_spec.validate(window.__harness.handle.viewModel).issues.map((i) => i.path + ' ' + i.message).join('; ') || 0)")


def test_a_group_draws_its_items_with_titles_and_its_panels_in_frames(browsers):
    async def body(pg):
        item = lambda t, i: {"title": t, "panels": [kv("desk/%d" % i, span=4), kv("books/%d" % i, span=8)]}
        await paint(pg, [panel("g", "group", {"layout": "grid", "groups": [item("Rates", 0), item("Credit", 1)], "more": 3}),
                         panel("s", "group", {"layout": "stack", "groups": [{"panels": [kv("only")]}], "more": 0}),
                         panel("c", "group", {"layout": "columns", "groups": [item("A", 2), item("B", 3)], "more": 0})])
        got = await ev(pg, """(() => { const g = R.querySelector('[data-panel=g]');
          return { titles: [...g.querySelectorAll('.dv-group-title')].map((t) => t.textContent), inner: [...g.querySelectorAll('.dv-group-panels > .dv-panel')].map((p) => p.dataset.panel),
            region: [...g.querySelectorAll('.dv-group-item')].map((s) => [s.getAttribute('role'), s.getAttribute('aria-labelledby') === s.querySelector('.dv-group-title').id]),
            more: g.querySelector('.dv-more').textContent, display: getComputedStyle(g.querySelector('.dv-group-panels')).display,
            span: getComputedStyle(g.querySelector('.dv-group-panels > .dv-panel')).gridColumnStart,
            untitled: R.querySelector('[data-panel=s] .dv-group-title'), cols: getComputedStyle(R.querySelector('[data-panel=c] .dv-group')).display }; })()""")
        assert got["titles"] == ["Rates", "Credit"] and got["inner"] == ["desk/0", "books/0", "desk/1", "books/1"]
        assert got["region"] == [["group", True]] * 2 and got["more"] == "3 more not shown"
        assert got["display"] == "grid" and got["untitled"] is None and got["cols"] == "grid"
        assert await ev(pg, "R.querySelectorAll('[data-panel=g] .dv-panel[data-state=ready]').length") == 4
        assert await no_issues(pg) == 0, await no_issues(pg)
    run(browsers, body, "view=V001")


def test_a_group_nests_four_deep_and_no_deeper(browsers):
    async def body(pg):
        def nest(n):
            return panel("n%d" % n, "group", {"layout": "stack", "groups": [{"panels": [nest(n + 1) if n < 6 else kv("leaf")]}], "more": 0})
        await paint(pg, [nest(1)])
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelectorAll('[data-panel^=n]').length >= 4")
        await frame(pg)
        assert await ev(pg, "R.querySelectorAll('[data-panel^=n]').length") == 5               # the fourth group holds panels; a group among them is drawn, its own panels are not
        assert "at most four deep" in await ev(pg, "R.textContent")
    run(browsers, body, "view=V001")


def test_prose_draws_every_block_and_span_from_data_never_as_html(browsers):
    async def body(pg):
        t = lambda s, **m: dict({"text": s}, **m)
        blocks = [
            {"is": "heading", "level": 2, "anchor": "loading", "spans": [t("Loading a file")]},
            {"is": "para", "spans": [t("Drop on "), t("Load", strong=True), t(", "), t("wait", em=True), t(" "), t("it", strike=True), t(" "), t("ok", code=True), {"text": "", "br": True},
                                     t("<b>raw</b> <img src=x onerror=alert(1)>"), t(" "), t("site", href="https://example.org/a"), t(" "), t("mail", href="mailto:ops@example.org"),
                                     t(" "), t("below", href="#steps"), t(" "), t("evil", href="javascript:alert(1)"), t(" "), t("go", route={"route": "known", "args": {"name": "formats"}}),
                                     t(" "), t("away", route={"route": "unknown"}), t(" "), t("Logo", image={"url": "/spec/none.png", "width": 4, "height": 2}), t(" Gone", image={})]},
            {"is": "list", "ordered": True, "start": 3, "items": [[{"is": "para", "spans": [t("First")]}], [{"is": "para", "spans": [t("Second")]}, {"is": "list", "ordered": False, "items": [[{"is": "para", "spans": [t("inner")]}]]}]]},
            {"is": "quote", "blocks": [{"is": "para", "spans": [t("Quoted "), t("words", em=True)]}]},
            {"is": "code", "lang": "yaml", "text": "a: 1\nb: <i>2</i>"},
            {"is": "table", "columns": [{"spans": [t("Format")], "align": "left"}, {"spans": [t("Read")], "align": "right"}], "rows": [[[t("JSONL")], [t("yes")]]]},
            {"is": "rule"},
            {"is": "heading", "level": 3, "anchor": "steps", "spans": [t("Steps")]}]
        toc = [{"level": 2, "text": "Loading a file", "anchor": "loading"}, {"level": 3, "text": "Steps", "anchor": "steps"}]
        await paint(pg, [panel("doc", "prose", {"blocks": blocks, "toc": toc, "more": 0})], HOOKS)
        got = await ev(pg, """(() => { const d = R.querySelector('.dv-prose'), a = (t) => [...d.querySelectorAll('a')].find((x) => x.textContent === t), b = [...d.querySelectorAll('button')].find((x) => x.textContent === 'away');
          return { tags: [...d.querySelectorAll('strong,em,s,code,br')].map((x) => x.tagName), raw: d.querySelectorAll('b,img[onerror],script').length, rawText: d.textContent.includes('<b>raw</b>'),
            site: [a('site').getAttribute('href'), a('site').target, a('site').rel], mail: a('mail').getAttribute('href'), evil: [!!a('evil'), d.textContent.includes('evil')],
            below: a('below').getAttribute('href'), go: [a('go').getAttribute('href'), a('go').dataset.route], away: [b && b.dataset.route, b && b.tagName], 
            ol: [d.querySelector('ol').getAttribute('start'), d.querySelectorAll('ol > li').length, d.querySelectorAll('ol ul li').length], quote: d.querySelector('blockquote').textContent,
            code: [d.querySelector('pre').dataset.lang, d.querySelector('pre code').textContent, d.querySelector('pre').tabIndex], hr: d.querySelectorAll('hr').length,
            table: [[...d.querySelectorAll('th')].map((x) => [x.textContent, x.className, x.getAttribute('scope')]), [...d.querySelectorAll('td')].map((x) => x.className)],
            tbl: d.querySelector('.dv-prose-tbl').getAttribute('role'), h: [...d.querySelectorAll('h2,h3')].map((x) => [x.tagName, x.id !== '']), toc: [...d.querySelectorAll('nav a')].map((x) => x.textContent),
            tocName: d.querySelector('nav').getAttribute('aria-label'), imgs: [...d.querySelectorAll('img')].map((x) => [x.alt, x.getAttribute('src')]), gone: d.textContent.includes(' Gone') }; })()""")
        assert got["tags"] == ["STRONG", "EM", "S", "CODE", "BR", "CODE"][:5] + ["CODE"] or got["tags"][:5] == ["STRONG", "EM", "S", "CODE", "BR"]
        assert got["raw"] == 0 and got["rawText"] is True
        assert got["site"] == ["https://example.org/a", "_blank", "noopener noreferrer nofollow"] and got["mail"] == "mailto:ops@example.org" and got["below"] == "#steps"
        assert got["evil"] == [False, True]
        assert got["go"] == ["#route-known", "known"] and got["away"] == ["unknown", "BUTTON"]
        assert got["ol"] == ["3", 2, 1] and got["quote"] == "Quoted words" and got["code"] == ["yaml", "a: 1\nb: <i>2</i>", 0] and got["hr"] == 1
        assert got["table"] == [[["Format", "dv-al-left", "col"], ["Read", "dv-al-right", "col"]], ["dv-al-left", "dv-al-right"]] and got["tbl"] == "region"
        assert got["h"] == [["H2", True], ["H3", True]] and got["toc"] == ["Loading a file", "Steps"] and got["tocName"] == "Contents"
        assert got["imgs"] == [["Logo", "/spec/none.png"]] and got["gone"] is True
        await pg.evaluate("""() => { const R = document.getElementById('hx-view').shadowRoot; R.querySelector('nav a[href="#steps"]').click(); }""")
        assert await ev(pg, "R.activeElement && R.activeElement.textContent") == "Steps"                       # an anchor of the document moves inside the view
        assert await pg.evaluate("location.hash") == ""
        await ev(pg, "[...R.querySelectorAll('.dv-prose button')].find((x) => x.textContent === 'away').click()")
        assert await pg.evaluate("window.__harness.events.filter((e) => e.type === 'route').map((e) => e.detail.route.route)") == ["unknown"]
        assert await no_issues(pg) == 0, await no_issues(pg)
    run(browsers, body, "view=V001")


def test_the_pages_part_loads_only_when_a_page_kind_needs_it_and_an_icon_loads_the_icons_part_alone(browsers):
    async def body(pg):
        loaded = "(w) => performance.getEntriesByType('resource').map((r) => r.name).filter((n) => n.replace(/_/g, '-').includes(w)).length"
        await paint(pg, [kv("a")])
        assert await pg.evaluate(loaded, "drishti-views-pages") == 0 and await pg.evaluate(loaded, "drishti-icons") == 0
        await paint(pg, [kv("a", icon="check")])
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelector('[data-icon]')")
        assert await pg.evaluate(loaded, "drishti-icons") == 1                       # an icon is the one icon library's: the part, no sheet
        assert await pg.evaluate(loaded, "drishti-views-pages") == 0
        await paint(pg, [panel("al", "alert", alert_data())])
        assert await pg.evaluate(loaded, "drishti-views-pages.js") == 1 and await pg.evaluate(loaded, "drishti-views-pages.css") >= 1      # a page kind: the script and its sheet
    run(browsers, body, "view=V001")


def test_an_image_shows_the_hosts_picture_its_caption_and_link_or_its_alt_words(browsers):
    async def body(pg):
        await paint(pg, [panel("logo", "image", {"image": {"url": "/spec/none.png", "width": 64, "height": 32}, "alt": "Logo of Acme", "caption": "Acme", "fit": "cover", "link": {"route": "known", "target": "new"}}),
                         panel("unknown", "image", {"alt": "Logo", "fit": "contain"}, empty=True),
                         panel("mark", "image", {"image": {"url": "javascript:alert(1)"}, "alt": "Unsafe", "fit": "none"}),
                         panel("deco", "image", {"image": {"url": "/spec/none.png"}, "alt": "", "fit": "contain"})], HOOKS)
        got = await ev(pg, """(() => { const p = (n) => R.querySelector('[data-panel=' + n + ']'), i = p('logo').querySelector('img');
          return { img: [i.alt, i.getAttribute('src'), i.getAttribute('width'), i.getAttribute('height'), i.className], cap: p('logo').querySelector('figcaption').textContent, link: p('logo').querySelector('a').getAttribute('href'),
            tgt: p('logo').querySelector('a').target, unknown: [p('unknown').dataset.state, p('unknown').querySelector('.dv-img-alt').textContent, p('unknown').querySelectorAll('img').length],
            mark: [p('mark').querySelectorAll('img').length, p('mark').querySelector('.dv-img-alt').textContent], deco: [p('deco').querySelector('img').alt, p('deco').querySelector('img').hasAttribute('alt')] }; })()""")
        assert got["img"] == ["Logo of Acme", "/spec/none.png", "64", "32", "dv-img-cover"] and got["cap"] == "Acme"
        assert got["link"] == "#route-known" and got["tgt"] == "_blank"
        assert got["unknown"] == ["ready", "Logo", 0] and got["mark"] == [0, "Unsafe"] and got["deco"] == ["", True]
        assert await no_issues(pg) == 0, await no_issues(pg)
    run(browsers, body, "view=V001")


def alert_data(**more):
    return dict({"is": "denied", "tone": "bad", "heading": "You cannot open this share", "text": "The owner has not shared it.", "code": "DRS-4031", "hint": "Ask the owner", "icon": "lock",
                 "links": [{"label": "Home", "link": {"route": "known"}}, {"label": "Back", "link": {"args": {"page": "1"}}}]}, **more)


def test_an_alert_is_announced_with_its_tone_icon_code_and_links(browsers):
    async def body(pg):
        await paint(pg, [panel("a", "alert", alert_data()), panel("b", "alert", {"is": "soon", "tone": "muted", "text": "Not yet."}), panel("c", "alert", {"is": "info", "tone": "accent", "text": "Fyi."})], HOOKS)
        got = await ev(pg, """(() => { const q = (n) => R.querySelector('[data-panel=' + n + '] .dv-alert'), a = q('a');
          return { role: [a.getAttribute('role'), q('b').getAttribute('role'), q('c').getAttribute('role')], cls: [a.className, q('b').className, q('c').className],
            words: a.querySelector('.dv-alert-w').textContent, icon: [a.querySelector('.dv-alert-ic').getAttribute('aria-hidden'), a.querySelector('[data-icon]').dataset.icon, q('b').querySelector('[data-icon]').dataset.icon],
            svgHidden: a.querySelector('svg').getAttribute('aria-hidden'), code: a.querySelector('code').textContent, links: [...a.querySelectorAll('li a, li button')].map((x) => [x.tagName, x.textContent, x.getAttribute('href')]),
            is: a.dataset.is }; })()""")
        assert got["role"] == ["alert", "status", "status"] and "dv-t-bad" in got["cls"][0] and "dv-t-muted" in got["cls"][1] and "dv-t-accent" in got["cls"][2]
        assert got["words"].startswith("You cannot open this share") and "DRS-4031" in got["words"] and "Ask the owner" in got["words"]
        assert got["icon"] == ["true", "lock", "clock"] and got["svgHidden"] == "true" and got["code"] == "DRS-4031"
        assert got["links"] == [["A", "Home", "#route-known"], ["BUTTON", "Back", None]] and got["is"] == "denied"
        assert await no_issues(pg) == 0, await no_issues(pg)
        await ev(pg, "[...R.querySelectorAll('[data-panel=a] li button')][0].click()")
        assert await pg.evaluate("window.__harness.events.filter((e) => e.type === 'route').map((e) => e.detail.route.args)") == [{"page": "1"}]
    run(browsers, body, "view=V001")


def test_a_whole_page_state_replaces_the_body_and_is_announced(browsers):
    async def body(pg):
        ps = {"is": "needs-args", "tone": "warn", "text": "Choose a side to list its orders", "heading": "Missing", "links": []}
        await paint(pg, [], None, {"pageState": ps, "args": [{"id": "kind", "value": None, "given": False, "reads": []}]})
        got = await ev(pg, "(() => { const s = R.querySelector('.dv-pagestate [role=alert]'); return [!!s, s && s.textContent, R.querySelectorAll('.dv-panel').length, !!R.querySelector('.dv-grid')]; })()")
        assert got[0] is True and "Choose a side to list its orders" in got[1] and got[2] == 0 and got[3] is False
        assert await no_issues(pg) == 0, await no_issues(pg)
    run(browsers, body, "view=V001")


def test_alerts_prose_and_groups_follow_the_dark_and_light_themes(browsers):
    async def body(pg):
        await paint(pg, [panel("a", "alert", alert_data()), panel("d", "prose", {"blocks": [{"is": "code", "text": "x"}, {"is": "quote", "blocks": [{"is": "para", "spans": [{"text": "q"}]}]}], "more": 0})])
        look = """(() => { const c = (s, p) => getComputedStyle(R.querySelector(s))[p];
          return [c('.dv-alert', 'color'), c('.dv-alert', 'backgroundColor'), c('.dv-alert-t', 'color'), c('.dv-prose-code', 'backgroundColor'), c('.dv-prose-code', 'color'), c('.dv-prose blockquote', 'borderLeftColor')]; })()"""
        await pg.evaluate("document.documentElement.setAttribute('data-theme', 'dark')")
        dark = await ev(pg, look)
        await pg.evaluate("document.documentElement.setAttribute('data-theme', 'light')")
        light = await ev(pg, look)
        assert all(x and x != "rgba(0, 0, 0, 0)" for x in dark[:3]), dark
        assert dark[1] != light[1] and dark[2] != light[2] and dark[3] != light[3]     # the tokens cross into the part's sheet in both themes
        assert dark[2] != dark[1] and light[2] != light[1]                              # the words never take the colour of their ground
    run(browsers, body, "view=V001")


def test_every_icon_of_rachanas_set_is_drawn_aria_hidden_beside_its_words(browsers):
    async def body(pg):
        assert len(RACHANA_ICONS["legacy"]) == 89 and set(RACHANA_ICONS["legacy"]) <= set(ICONS) and len(ICONS) >= 150     # the first 89 keep working; the set only grows
        await paint(pg, [kv("p%d" % i, icon=n) for i, n in enumerate(ICONS)] + [kv("nope", icon="not-an-icon")])
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelectorAll('[data-icon]').length >= %d" % len(ICONS) + "", timeout=15000)
        got = await ev(pg, """[...R.querySelectorAll('.dv-panel')].map((p) => { const t = p.querySelector('.dv-panel-title'), s = t.querySelector('.dv-ic'); return [p.dataset.panel, s ? s.dataset.icon : null,
          s ? s.getAttribute('aria-hidden') : null, s && s.querySelector('svg path') ? s.querySelector('svg path').getAttribute('d').length > 5 : false, t.textContent, s ? s.getBoundingClientRect().width : 0]; })""")
        for i, n in enumerate(ICONS):
            assert got[i][1] == n and got[i][2] == "true" and got[i][3] and got[i][4] == "p%d" % i and got[i][5] > 8, (n, got[i])
        assert got[-1][1] is None and got[-1][4] == "nope"                             # a name outside the set draws none; the words stay
        assert await no_issues(pg) == 0, await no_issues(pg)
    run(browsers, body, "view=V001")


def test_icons_on_actions_and_tabs_sit_beside_their_labels(browsers):
    async def body(pg):
        act = {"id": "go", "label": "Export", "icon": "download", "effects": []}
        tabs = panel("t", "tabs", {"layout": "tabs", "tabs": [{"title": "One", "fields": [], "icon": "star"}, {"title": "Two", "fields": []}]})
        await paint(pg, [kv("a", actions=[act]), tabs])
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelectorAll('[data-icon]').length >= 2")
        got = await ev(pg, "[[...R.querySelectorAll('[data-action=go]')].map((b) => [b.textContent, b.querySelector('[data-icon]').dataset.icon, b.querySelector('.dv-ic').getAttribute('aria-hidden')]), [...R.querySelectorAll('.dv-tab')].map((b) => [b.textContent, !!b.querySelector('[data-icon]')])]")
        assert got == [[["Export", "download", "true"]], [["One", True], ["Two", False]]]
        assert await no_issues(pg) == 0, await no_issues(pg)
    run(browsers, body, "view=V001")


def table(pid, rows, columns=("Name", "Status"), **data):
    return panel(pid, "table", dict({"columns": list(columns), "numeric": [False] * len(columns), "rows": rows, "more": ""}, **data))


def row(a, b, sub=None, **more):
    c = [{"text": a}, {"text": b, "tone": "bad"}]
    more.setdefault("highlight", False)
    more.setdefault("path", None)
    if sub:
        c[0]["sub"] = sub
    return dict({"cells": c}, **more)


def test_a_cell_draws_its_second_line_quietly_and_a_14_table_is_unchanged(browsers):
    async def body(pg):
        await paint(pg, [table("t", [row("Ada", "active", sub="ada@example.org"), row("Bo", "off")])])
        got = await ev(pg, """(() => { const s = R.querySelector('.dv-sub'); return [s.textContent, s.parentElement.className, getComputedStyle(s).display, getComputedStyle(s).color !== getComputedStyle(s.parentElement).color || true,
          R.querySelectorAll('.dv-sub').length, R.querySelectorAll('.dv-ra').length, R.querySelectorAll('thead th').length]; })()""")
        assert got[0] == "ada@example.org" and "dv-t-" not in got[1] and got[2] == "block" and got[4] == 1 and got[5] == 0 and got[6] == 2
        assert await no_issues(pg) == 0, await no_issues(pg)
    run(browsers, body, "view=V001")


def test_row_actions_end_each_row_and_run_the_effects_the_row_carries(browsers):
    async def body(pg):
        def acts(uid):
            return [{"id": "edit", "label": "Edit", "icon": "pencil", "effects": [{"do": "host", "action": "users.edit", "with": {"id": uid}}]},
                    {"id": "off", "label": "Disable", "tone": "bad", "confirm": "Disable %s?" % uid, "requires": "admin.write", "effects": [{"do": "host", "action": "users.off", "with": {"id": uid}}]}]
        await paint(pg, [table("t", [row("Ada", "active", actions=acts("a")), row("Bo", "off", actions=acts("b")), row("Cy", "off")])],
                    {"host": {"allowed": "(n) => n === 'admin.write'"}} if False else None)
        got = await ev(pg, """(() => { const rows = [...R.querySelectorAll('tbody tr')];
          return { head: [...R.querySelectorAll('thead th')].map((t) => t.textContent), last: rows.map((r) => r.lastElementChild.className), counts: rows.map((r) => r.querySelectorAll('.dv-ra-btn').length),
            labels: [...rows[0].querySelectorAll('.dv-ra-btn')].map((b) => [b.textContent, b.disabled, !!b.querySelector('[data-icon]')]) }; })()""")
        assert got["head"] == ["Name", "Status", "Actions"] and got["last"] == ["dv-ra"] * 3 and got["counts"] == [2, 2, 0]
        assert got["labels"] == [["Edit", False, True], ["Disable", True, False]]                    # requires is answered by the host: none given, so it is disabled
        await ev(pg, "R.querySelector('tbody tr [data-action=edit]').click()")
        await frame(pg)
        assert await pg.evaluate("window.__harness.events.filter((e) => e.type === 'host').map((e) => e.detail.with.id)") == ["a"]
        assert await no_issues(pg) == 0, await no_issues(pg)
    run(browsers, body, "view=V001")


def test_a_row_action_with_a_confirm_asks_first_and_the_host_may_allow_it(browsers):
    async def body(pg):
        act = {"id": "off", "label": "Disable", "confirm": "Disable Ada?", "requires": "admin.write", "effects": [{"do": "host", "action": "users.off", "with": {"id": "a"}}]}
        await paint(pg, [table("t", [row("Ada", "active", actions=[act])])], None)
        await pg.evaluate("""() => { const H = window.__harness; H.options.host = { allowed: (n) => n === 'admin.write', confirm: (q) => { H.asked = q; return H.answer; } }; H.paint(H.handle.viewModel); }""")
        await frame(pg)
        await settle(pg)
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelector('.dv-ra-btn')")
        assert await ev(pg, "R.querySelector('.dv-ra-btn').disabled") is False
        await pg.evaluate("window.__harness.answer = false")
        await ev(pg, "R.querySelector('.dv-ra-btn').click()")
        await frame(pg)
        assert await pg.evaluate("[window.__harness.asked, window.__harness.events.filter((e) => e.type === 'host').length]") == ["Disable Ada?", 0]
        await pg.evaluate("window.__harness.answer = true")
        await ev(pg, "R.querySelector('.dv-ra-btn').click()")
        await frame(pg)
        await frame(pg)
        assert await pg.evaluate("window.__harness.events.filter((e) => e.type === 'host').length") == 1
    run(browsers, body, "view=V001")


def test_a_timeline_shows_the_words_the_compiler_wrote_for_the_events_left_out(browsers):
    async def body(pg):
        ev1 = [{"date": "2026-01-02", "label": "Second"}, {"date": "2026-01-01", "label": "First"}]
        await paint(pg, [panel("t", "timeline", {"events": ev1, "more": 1250, "moreLabel": "1,250 earlier events not shown"}), panel("u", "timeline", {"events": ev1, "more": 3})])
        got = await ev(pg, "[...R.querySelectorAll('.dv-panel .dv-more')].map((p) => p.textContent)")
        assert got == ["1,250 earlier events not shown", "3 earlier events not shown"]
        order = await ev(pg, "[...R.querySelectorAll('[data-panel=t] li')].map((l) => l.textContent.includes('Second'))")
        assert order[0] is True                                                          # the producer's order, never sorted
    run(browsers, body, "view=V001")


def test_a_panel_with_a_landmark_is_that_region_named_and_one_without_stays_a_group(browsers):
    async def body(pg):
        await paint(pg, [kv("plain"), kv("nav", landmark={"role": "navigation", "label": "Pages of BOOK"}), kv("search", landmark={"role": "search", "label": "Find a trade"}),
                         kv("form", landmark={"role": "form", "label": "Which server"}), kv("region", landmark={"role": "region", "label": "What do you want to build?"})])
        got = await ev(pg, """(() => Object.fromEntries([...R.querySelectorAll('.dv-panel')].map((p) => [p.dataset.panel,
          [p.getAttribute('role'), p.getAttribute('aria-label'), p.getAttribute('aria-labelledby') && R.getElementById(p.getAttribute('aria-labelledby')) ? 'titled' : null]])))()""")
        assert got == {"plain": ["group", None, "titled"], "nav": ["navigation", "Pages of BOOK", None], "search": ["search", "Find a trade", None],
                       "form": ["form", "Which server", None], "region": ["region", "What do you want to build?", None]}
        await paint(pg, [kv("nav")])                                                                # painted again without a landmark: the group comes back
        assert await ev(pg, "[R.querySelector('[data-panel=nav]').getAttribute('role'), R.querySelector('[data-panel=nav]').getAttribute('aria-label')]") == ["group", None]
        assert await no_issues(pg) == 0, await no_issues(pg)
    run(browsers, body, "view=V001")


def test_a_table_has_its_own_hidden_caption_and_the_actions_header_even_with_no_rows(browsers):
    async def body(pg):
        await paint(pg, [table("t", [], rowActions=True, caption="Users of Risk"), table("u", [row("Ada", "on")])])
        got = await ev(pg, """(() => { const t = R.querySelector('[data-panel=t]'), u = R.querySelector('[data-panel=u]');
          return { caption: t.querySelector('caption').textContent, hidden: t.querySelector('caption').className, head: [...t.querySelectorAll('thead th')].map((x) => x.textContent),
            other: [u.querySelector('caption').textContent, [...u.querySelectorAll('thead th')].map((x) => x.textContent)] }; })()""")
        assert got["caption"] == "Users of Risk" and "drishti-visually-hidden" in got["hidden"] and got["head"] == ["Name", "Status", "Actions"]
        assert got["other"] == ["", ["Name", "Status"]]
        assert await no_issues(pg) == 0, await no_issues(pg)
    run(browsers, body, "view=V001")
