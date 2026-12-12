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
"""The Shell (drishti-views' shell part): a page's chrome drawn from a host's captured shell model (tests/support/drishti_shell-model.json) in the static shell
harness (elements/drishti-views-core/drishti_shell-harness.html), under a strict CSP. Each region (the top bar, the menus, the tools, the person's menu, the theme menu,
the business date, Live, the section tabs, the rail, the notices, the page's head and the footer), each mode (full, bare, embed, print), the keys of the menus,
the theme kept in the browser, a phone's width, the landmarks and names, and the host's own chrome of the same model (tests/support/drishti_shell-chrome.html)
compared with the Shell's drawing of it. DRISHTI_SHELL_SHOTS names a folder for screenshots (none are taken otherwise)."""
import json
import os
from pathlib import Path

import pytest

from test_views_browser import ORIGIN, frame, router

pytestmark = pytest.mark.spread

PAGE = "/elements/drishti-views-core/drishti_shell-harness.html"
SUPPORT = Path(__file__).resolve().parent / "support"
MODEL = json.loads((SUPPORT / "drishti_shell-model.json").read_text(encoding="utf-8"))["model"]
SHOTS = os.environ.get("DRISHTI_SHELL_SHOTS")
READY = "() => window.__shell && window.__shell.ready"
ROOT = "document.querySelector('.dsh')"


async def shot(pg, name):
    if SHOTS:
        Path(SHOTS).mkdir(parents=True, exist_ok=True)
        await pg.screenshot(path=str(Path(SHOTS) / name), full_page=False)


async def icons(pg):
    """The icon slots are filled by the pages part, loaded on demand."""
    await pg.wait_for_function("() => !document.querySelector('.dsh-ic[data-icon]:empty')", timeout=15000)


def run(browsers, body, query="", width=1440, height=950):
    async def go():
        async with browsers.page(width, height, route=router()) as pg:
            await pg.goto(ORIGIN + PAGE + ("?" + query if query else ""))
            await pg.wait_for_function(READY, timeout=30000)
            assert await pg.evaluate("window.__shell.error || null") is None
            await frame(pg)
            await body(pg)
            assert pg.errors == [], pg.errors
            assert await pg.evaluate("window.__csp") == []            # nothing inline: the strict CSP holds
    browsers.run(go(), timeout=120)


def ev(pg, js):
    return pg.evaluate("() => { const R = " + ROOT + "; return (" + js + "); }")


def events(pg, kind=None):
    return pg.evaluate("(k) => window.__shell.events.filter((e) => !k || e.type === k)", kind)


def test_the_top_bar_draws_the_brand_the_command_line_the_date_the_menus_and_the_tools(browsers):
    async def body(pg):
        await icons(pg)
        got = await ev(pg, """{
          banner: R.querySelectorAll('header[role=banner]').length, brand: R.querySelector('.dsh-brand').getAttribute('aria-label'),
          brandHref: R.querySelector('.dsh-brand').getAttribute('href'), name: R.querySelector('.dsh-name').textContent,
          search: R.querySelector('form[role=search] label').textContent, cmd: R.querySelector('[data-sh-part=command]').getAttribute('role'),
          date: [R.querySelector('[data-sh-part=date]').value, R.querySelector('[data-sh-part=date]').min, R.querySelector('[data-sh-part=date]').max],
          dateLabel: R.querySelector('.dsh-asof label').textContent,
          nav: R.querySelector('nav.dsh-menus').getAttribute('aria-label'), menus: [...R.querySelectorAll('.dsh-mbtn')].map((b) => [b.textContent, b.getAttribute('aria-current')]),
          tools: [...R.querySelectorAll('.dsh-tools > [data-sh-tool]')].map((t) => t.getAttribute('data-sh-tool')),
          approvals: R.querySelector('[data-sh-tool=approvals]').getAttribute('href'), bell: R.querySelector('[data-sh-tool=bell]').getAttribute('aria-label'),
          packs: R.querySelector('[data-sh-tool=packs] .dsh-tcount').textContent, live: R.querySelector('.dsh-live').getAttribute('aria-pressed'),
          user: R.querySelector('.dsh-user').textContent, icons: R.querySelectorAll('.dsh-bar .dsh-ic svg').length }""")
        assert got["banner"] == 1 and got["brand"] == "Drishti home" and got["name"] == "Drishti"
        assert got["brandHref"] == "/?from=/admin/users"
        assert got["search"] == "Command" and got["cmd"] == "combobox"
        assert got["date"] == [MODEL["business_date"]["selected"], MODEL["business_date"]["earliest"], MODEL["business_date"]["current"]]
        assert got["dateLabel"] == "Business date" and got["nav"] == "Main"
        assert got["menus"] == [[m["label"], "true" if m["active"] else None] for m in MODEL["menus"]]
        assert got["tools"] == ["approvals", "bell", "packs", "theme", "live", "account"]
        assert got["approvals"] == "/approvals" and got["bell"] == "Inbox and alerts"
        assert got["packs"] == str(sum(1 for p in MODEL["packs"] if p["active"])) and got["live"] == "true"
        assert got["user"] == "AAlex" and got["icons"] > 50
        await shot(pg, "shell-full-dark.png")
    run(browsers, body)


def test_the_menus_open_as_mega_panels_and_the_keys_move_through_them(browsers):
    async def body(pg):
        admin = [m["label"] for m in MODEL["menus"]].index("Admin")
        cols = await ev(pg, "[...R.querySelectorAll('.dsh-mega')].map((p) => [p.querySelectorAll('.dsh-mcol').length, p.querySelectorAll('a.dsh-mi').length, p.hidden])")
        assert cols == [[len(m["columns"]), sum(len(c["items"]) for c in m["columns"]), True] for m in MODEL["menus"]]
        current = await ev(pg, "[...R.querySelectorAll('.dsh-mega a[aria-current=page]')].map((a) => [a.querySelector('.dsh-mlab').textContent, a.getAttribute('href')])")
        assert current == [["Users", "/admin/users"]]
        await pg.focus(".dsh-mbtn >> nth=0")
        await pg.keyboard.press("ArrowDown")                                             # Down opens the panel on its first entry
        st = await ev(pg, "[R.querySelector('.dsh-mbtn').getAttribute('aria-expanded'), document.activeElement.querySelector('.dsh-mlab').textContent, !R.querySelector('.dsh-mega').hidden]")
        assert st == ["true", MODEL["menus"][0]["columns"][0]["items"][0]["label"], True]
        await pg.keyboard.press("ArrowDown")
        assert await ev(pg, "document.activeElement.querySelector('.dsh-mlab').textContent") == MODEL["menus"][0]["columns"][0]["items"][1]["label"]
        await pg.keyboard.press("End")
        assert await ev(pg, "document.activeElement.querySelector('.dsh-mlab').firstChild.textContent") == MODEL["menus"][0]["columns"][-1]["items"][-1]["label"]
        await pg.keyboard.press("Escape")                                                # Esc closes it and the focus goes back to its button
        assert await ev(pg, "[document.activeElement.textContent, R.querySelector('.dsh-mbtn').getAttribute('aria-expanded'), R.querySelector('.dsh-mega').hidden]") == [MODEL["menus"][0]["label"], "false", True]
        await pg.keyboard.press("ArrowRight")                                            # the arrows move along the row of menus
        assert await ev(pg, "document.activeElement.textContent") == MODEL["menus"][1]["label"]
        await pg.keyboard.press("ArrowLeft")
        await pg.keyboard.press("ArrowLeft")
        assert await ev(pg, "document.activeElement.textContent") == MODEL["menus"][-1]["label"]
        await pg.keyboard.press("Enter")                                                 # Enter opens; Up opens on the last entry
        assert await ev(pg, "document.activeElement.getAttribute('aria-expanded')") == "true"
        await pg.keyboard.press("Escape")
        await pg.keyboard.press("ArrowUp")
        assert await ev(pg, "document.activeElement.querySelector('.dsh-mlab').textContent") == MODEL["menus"][-1]["columns"][-1]["items"][-1]["label"]
        await pg.mouse.click(700, 600)                                                   # a press outside closes it
        assert await ev(pg, "R.querySelectorAll('.dsh-mega:not([hidden])').length") == 0
        await pg.click(f".dsh-mbtn >> nth={admin}")
        await frame(pg)
        box = await ev(pg, "(() => { const p = R.querySelector('.dsh-open .dsh-mega').getBoundingClientRect(); return [p.left >= 0, p.right <= innerWidth, p.top > 40]; })()")
        assert box == [True, True, True]
        await shot(pg, "shell-menu-admin.png")
        await pg.keyboard.press("Tab")                                                   # the focus leaving the menu closes it
        await pg.click(".dsh-mbtn >> nth=1")
        await pg.click(".dsh-mbtn >> nth=2")                                             # one open at a time
        assert await ev(pg, "R.querySelectorAll('.dsh-mega:not([hidden])').length") == 1
        opened = [e["detail"] for e in await events(pg, "menu")]
        assert {"id": "menu-2", "open": True} in opened and {"id": "menu-1", "open": False} in opened
    run(browsers, body)


def test_a_menu_item_with_a_command_to_finish_fills_the_command_line(browsers):
    item = next(i for m in MODEL["menus"] for c in m["columns"] for i in c["items"] if i["fill"])
    menu = next(n for n, m in enumerate(MODEL["menus"]) if any(i is item for c in m["columns"] for i in c["items"]))

    async def body(pg):
        await pg.click(f".dsh-mbtn >> nth={menu}")
        await pg.click(f".dsh-mi[data-fill='{item['cmd']}']")
        got = await ev(pg, "[R.querySelector('[data-sh-part=command]').value, document.activeElement.getAttribute('data-sh-part'), location.search, R.querySelectorAll('.dsh-mega:not([hidden])').length]")
        assert got == [item["cmd"] + " ", "command", "", 0]
        assert await ev(pg, "R.querySelector('.dsh-mi[data-fill] .dsh-mcmd').textContent.endsWith(' …')")
        assert [e["detail"] for e in await events(pg, "fill")] == [{"command": item["cmd"]}]
        await pg.fill("[data-sh-part=command]", "USERS admin")
        await pg.press("[data-sh-part=command]", "Enter")                                # the command event carries the text; the harness cancels the route
        assert [e["detail"] for e in await events(pg, "command")] == [{"text": "USERS admin"}]
    run(browsers, body)


def test_the_theme_menu_puts_a_theme_in_force_remembers_it_and_light_and_dark_differ(browsers):
    async def body(pg):
        bar = "getComputedStyle(R.querySelector('.dsh-bar')).backgroundColor"
        dark = await ev(pg, bar)
        await pg.click("[data-sh-tool=theme] > button")
        got = await ev(pg, "[...R.querySelectorAll('[data-theme-choice]')].map((b) => [b.getAttribute('data-theme-choice'), b.textContent, b.getAttribute('aria-pressed'), getComputedStyle(b.querySelector('.dsh-sw')).backgroundImage.startsWith('linear-gradient')])")
        assert [g[:2] for g in got] == [[t["id"], t["label"]] for t in MODEL["themes"]]
        assert [g[2] for g in got] == ["true" if t["id"] == "terminal" else "false" for t in MODEL["themes"]] and all(g[3] for g in got)
        await pg.click("[data-theme-choice=light]")
        state = await ev(pg, "[document.documentElement.getAttribute('data-theme'), localStorage.getItem('drishti.theme'), R.querySelector('[data-theme-choice=light]').getAttribute('aria-pressed'), R.querySelector('[data-sh-tool=theme] > div, [data-sh-tool=theme] > ul').hidden, document.activeElement.getAttribute('aria-label')]")
        assert state == ["light", "light", "true", True, "Choose theme"]
        assert [e["detail"] for e in await events(pg, "theme")] == [{"theme": "light"}]
        light = await ev(pg, bar)
        assert light != dark
        ink = await ev(pg, "getComputedStyle(R.querySelector('.dsh-name')).color")
        await shot(pg, "shell-full-light.png")
        await pg.reload()                                                                # remembered in this browser: the next page opens in it
        await pg.wait_for_function(READY, timeout=30000)
        assert await pg.evaluate("document.documentElement.getAttribute('data-theme')") == "light"
        assert await ev(pg, bar) == light and await ev(pg, "getComputedStyle(R.querySelector('.dsh-name')).color") == ink
        await pg.evaluate("document.documentElement.setAttribute('data-user-theme', 'blue'); window.__shell.mount()")   # the person's own theme wins
        assert await pg.evaluate("document.documentElement.getAttribute('data-theme')") == "blue"
        await pg.evaluate("localStorage.removeItem('drishti.theme')")
    run(browsers, body)


def test_the_person_s_menu_the_packs_the_date_and_live(browsers):
    async def body(pg):
        await pg.click(".dsh-user")
        who = await ev(pg, """{ head: [...R.querySelectorAll('.dsh-umenu .dsh-who > div')].map((d) => d.textContent), links: [...R.querySelectorAll('.dsh-umenu a')].map((a) => [a.textContent.trim(), a.getAttribute('href')]),
          out: R.querySelector('.dsh-umenu [data-sh-tool=sign-out]').textContent.trim() }""")
        assert who["head"][:2] == ["Alex", "admin"]
        assert __import__("re").fullmatch(r"\d\d:\d\d:\d\d NY", who["head"][2])
        assert who["links"] == [[l["label"], l["href"]] for l in MODEL["user"]["links"]] and who["out"] == "Sign out"
        await pg.click("[data-sh-tool=sign-out]")
        assert len(await events(pg, "sign-out")) == 1
        await pg.click("[data-sh-tool=packs] > button")
        assert await ev(pg, "R.querySelectorAll('.dsh-packs input[type=checkbox]:checked').length") == len(MODEL["packs"])
        await pg.click(".dsh-packs .dsh-fk >> nth=1")                                     # none
        assert await ev(pg, "R.querySelectorAll('.dsh-packs input:checked').length") == 0
        await pg.click(".dsh-packs .dsh-fk >> nth=0")                                     # all, then one off
        await pg.click(".dsh-pack >> nth=1")
        await pg.click(".dsh-packs .dsh-pill")
        names = (await events(pg, "packs"))[0]["detail"]["names"]
        assert names == [p["name"] for i, p in enumerate(MODEL["packs"]) if i != 1]
        await pg.fill("[data-sh-part=date]", "2026-11-03")
        await pg.dispatch_event("[data-sh-part=date]", "change")
        assert (await events(pg, "asof"))[-1]["detail"] == {"date": "2026-11-03", "knownAt": ""}
        await pg.click(".dsh-live")
        assert (await events(pg, "live"))[-1]["detail"] == {"on": False}
        await pg.click("[data-sh-tool=find]")
        await pg.click("[data-sh-tool=approvals]")                                        # an address of the host's: the link event (cancelled here)
        assert len(await events(pg, "find")) == 1 and (await events(pg, "link"))[-1]["detail"] == {"href": "/approvals"}
        await pg.evaluate("window.__shell.shell.setCount('bell', 3)")
        assert await ev(pg, "[R.querySelector('[data-sh-count=bell]').hidden, R.querySelector('[data-sh-count=bell]').textContent]") == [False, "3"]
        # a picked date: a snapshot, time travel, Live paused
        await pg.evaluate("""(() => { const m = JSON.parse(JSON.stringify(window.__shell.model)); Object.assign(m.business_date, { asof: '2026-11-07', selected: '2026-11-08', live: false });
          window.__shell.shell.update({ model: m }); })()""")
        past = await ev(pg, """[R.querySelector('.dsh-asof').classList.contains('dsh-past'), R.querySelector('.dsh-live').getAttribute('aria-pressed'), R.querySelector('.dsh-live').getAttribute('aria-label'),
          R.querySelector('.dsh-known-btn').getAttribute('aria-label'), R.querySelector('[data-sh-part=known]').hidden, R.querySelector('.dsh-note').textContent]""")
        assert past == [True, "false", "Live updates paused — click to resume", "Known at: time travel", True, "↩ 2026-11-07"]
        await pg.click(".dsh-known-btn")
        await pg.fill("[data-sh-part=known]", "2026-11-07T10:30")
        await pg.dispatch_event("[data-sh-part=known]", "change")
        assert (await events(pg, "asof"))[-1]["detail"] == {"date": "2026-11-08", "knownAt": "2026-11-07T10:30"}
    run(browsers, body)


@pytest.mark.parametrize("theme", ["light", "terminal"])
def test_the_section_tabs_and_the_rail_are_drawn_on_the_pages_they_hold(browsers, theme):
    async def body(pg):
        tabs = await ev(pg, "[R.querySelector('nav.dsh-tabs').getAttribute('aria-label'), R.querySelectorAll('nav.dsh-tabs a').length, [...R.querySelectorAll('nav.dsh-tabs a[aria-current=page]')].map((a) => a.textContent), R.querySelector('nav.dsh-rail'), !!R.querySelector('footer')]")
        assert tabs == ["Sections", len(MODEL["section_tabs"]), ["Users"], None, True]
        assert await ev(pg, "R.querySelector('nav.dsh-tabs a').getAttribute('title')") == MODEL["section_tabs"][0]["desc"]
        await pg.evaluate("window.__shell.shell.update({ model: Object.assign({}, window.__shell.model, { section_label: 'Administration' }) })")       # the host names its strip
        assert await ev(pg, "R.querySelector('nav.dsh-tabs').getAttribute('aria-label')") == "Administration"
        await pg.evaluate("window.__shell.shell.update({ model: Object.assign({}, window.__shell.model, { section_label: '' }) })")
        assert await ev(pg, "R.querySelector('nav.dsh-tabs').getAttribute('aria-label')") == "Sections"
        await pg.evaluate("window.__shell.shell.update({ page: { chrome: 'full', section: 'admin.roles' } })")       # the page names its section
        assert await ev(pg, "[...R.querySelectorAll('nav.dsh-tabs a[aria-current=page]')].map((a) => a.textContent)") == ["Roles"]
        await pg.evaluate("window.__shell.shell.update({ page: null, model: Object.assign({}, window.__shell.model, { path: '/t' }) })")
        assert await ev(pg, "[R.querySelector('nav.dsh-tabs'), R.querySelector('nav.dsh-rail')]") == [None, None]
        await pg.evaluate("window.__shell.shell.update({ model: Object.assign({}, window.__shell.model, { path: '/bi/w/me' }) })")
        rail = await ev(pg, """[R.querySelector('nav.dsh-rail').getAttribute('aria-label'), R.querySelectorAll('nav.dsh-rail a').length, [...R.querySelectorAll('nav.dsh-rail [aria-current=page]')].map((a) => a.textContent),
          R.querySelector('nav.dsh-rail [data-sh-tool=keys]').getAttribute('aria-label'), !!R.querySelector('footer'), getComputedStyle(R.querySelector('.dsh-body')).display,
          R.querySelector('.dsh-body').firstElementChild.tagName]""")
        assert rail == ["Section", len(MODEL["rail"]), ["My workspace"], "Keys on this screen (?)", False, "grid", "NAV"]
        await pg.click("nav.dsh-rail [data-sh-tool=keys]")
        assert len(await events(pg, "keys")) == 1
        await shot(pg, "shell-rail.png")
        assert await ev(pg, "document.getElementById('hx-content').closest('main') !== null")         # the page's content stays in the main region through every update
    run(browsers, body, "theme=" + theme)


def test_the_page_asks_a_title_a_breadcrumb_notices_and_head_tools(browsers):
    async def body(pg):
        await icons(pg)
        assert await pg.title() == "Users · Drishti"
        crumbs = await ev(pg, """{ nav: R.querySelector('nav.dsh-crumbs').getAttribute('aria-label'), items: [...R.querySelectorAll('.dsh-crumbs li')].map((l) => [l.textContent, l.getAttribute('aria-current')]),
          link: R.querySelector('.dsh-crumbs a').getAttribute('href'), icon: !!R.querySelector('.dsh-crumbs li:last-child svg') }""")
        assert crumbs == {"nav": "Breadcrumb", "items": [["Admin", None], ["Users", "page"]], "link": "/admin", "icon": True}
        assert await ev(pg, "[...R.querySelectorAll('.dsh-head h1')].map((h) => h.textContent)") == ["Users"]          # the page's title is its h1, the first heading of the page
        await pg.wait_for_selector(".dsh-notice.dv-notice")                                                 # the page's notices are the overlays part's noticeEl
        notes = await ev(pg, "[...R.querySelectorAll('.dsh-notice')].map((n) => [n.getAttribute('role'), n.querySelector('.dsh-ntext, .dv-notice-t').textContent, !!n.querySelector('.dsh-x, .dv-notice-x')])")
        assert notes == [["alert", "The default password is still set", True], ["status", "Read only until the review ends", False]]
        await pg.click(".dsh-notice .dsh-x, .dsh-notice .dv-notice-x")
        assert await ev(pg, "R.querySelectorAll('.dsh-notice').length") == 1 and (await events(pg, "dismiss"))[0]["detail"] == {"id": "default-password"}
        await pg.evaluate("window.__shell.shell.update({})")                                              # a closed notice stays closed
        assert await ev(pg, "R.querySelectorAll('.dsh-notice').length") == 1
        tools = await ev(pg, "[R.querySelector('.dsh-htools').getAttribute('role'), R.querySelector('.dsh-htools').getAttribute('aria-label'), [...R.querySelectorAll('.dsh-htools > button, .dsh-htools > .dsh-drop > button')].map((b) => [b.textContent, b.disabled, b.title])]")
        assert tools == ["group", "Page tools", [["New user", False, ""], ["Remove all", False, ""], ["Lock", True, "Only an owner may lock"], ["Export", False, ""]]]
        await pg.click("[data-action=new]")
        assert (await events(pg, "action"))[-1]["detail"] == {"id": "new", "label": "New user", "effects": [{"open": "new-user"}]}
        await pg.click("[data-action=drop]")                                                              # asked first
        assert await pg.evaluate("document.querySelector('dialog.dsh-ask').open") and await pg.evaluate("document.activeElement.dataset.ask") == "no"
        await pg.click("dialog.dsh-ask [data-ask=yes]")
        await pg.wait_for_function("() => window.__shell.events.filter((e) => e.type === 'action').length === 2")
        assert (await events(pg, "action"))[-1]["detail"]["id"] == "drop"
        await pg.click("[data-action=export]")
        await pg.click("[data-action=csv]")
        assert (await events(pg, "action"))[-1]["detail"] == {"id": "csv", "label": "CSV", "effects": [{"host": "export.csv"}]}
        await shot(pg, "shell-page-asks.png")
    run(browsers, body, "page=1")


@pytest.mark.parametrize("mode", ["bare", "embed", "print"])
def test_each_mode_draws_only_its_chrome(browsers, mode):
    async def body(pg):
        got = await ev(pg, """{ mode: R.dataset.mode, banner: R.querySelectorAll('header').length, navs: R.querySelectorAll('nav').length, main: R.querySelectorAll('main').length,
          footer: R.querySelectorAll('footer').length, skip: !!R.querySelector('.dsh-skip'), buttons: R.querySelectorAll('button').length, notices: R.querySelectorAll('.dsh-notice').length,
          content: !!R.querySelector('.dsh-region #hx-content'), print: R.querySelector('.dsh-print') && R.querySelector('.dsh-print').textContent,
          fine: R.querySelector('.dsh-fine') && R.querySelector('.dsh-fine').textContent }""")
        assert got["mode"] == mode and got["content"] and got["navs"] == 0 and got["skip"] is False
        if mode == "bare":
            assert (got["banner"], got["main"], got["footer"], got["notices"], got["buttons"]) == (0, 1, 0, 2, 1)       # the page's notices, one dismissible
        if mode == "embed":
            assert (got["banner"], got["main"], got["footer"], got["notices"]) == (0, 0, 0, 0)                          # the embedding page owns its landmarks; page asks ignored
        if mode == "print":
            assert (got["banner"], got["main"], got["footer"]) == (1, 1, 1)
            assert got["print"] == "DrishtiUsersBusiness date " + MODEL["business_date"]["current"]
            assert got["fine"].startswith(MODEL["footer"]["fine"]) and got["buttons"] == 0                             # paper: no controls, a notice not even closable
        await shot(pg, f"shell-{mode}.png")
    run(browsers, body, f"mode={mode}&page=1")


def test_the_page_asks_a_mode_and_a_request_s_embed_wins(browsers):
    async def body(pg):
        await pg.evaluate("window.__shell.shell.update({ page: { chrome: 'bare' } })")
        assert await ev(pg, "[R.dataset.mode, R.querySelectorAll('header').length]") == ["bare", 0]
        await pg.evaluate("window.__shell.shell.update({ page: { chrome: 'full' }, model: Object.assign({}, window.__shell.model, { mode: 'embed' }) })")
        assert await ev(pg, "R.dataset.mode") == "embed"
        await pg.evaluate("window.__shell.shell.update({ mode: 'print' })")                                   # the host's own decision wins over both
        assert await ev(pg, "R.dataset.mode") == "print"
    run(browsers, body)


def test_someone_not_signed_in_sees_the_public_bar(browsers):
    async def body(pg):
        got = await ev(pg, """{ banner: R.querySelectorAll('header[role=banner]').length, nav: R.querySelector('header nav').getAttribute('aria-label'),
          links: [...R.querySelectorAll('.dsh-plinks > a')].map((a) => [a.textContent, a.getAttribute('href')]), menus: R.querySelectorAll('.dsh-mbtn').length,
          theme: !!R.querySelector('[data-sh-tool=theme]'), brand: R.querySelector('.dsh-brand').getAttribute('href'), search: R.querySelectorAll('[role=search]').length }""")
        assert got["banner"] == 1 and got["nav"] == "Primary" and got["menus"] == 0 and got["theme"] and got["search"] == 0
        assert got["brand"] == "/"                                                                             # no page address on the way home of someone signed out
        assert got["links"] == [[p["label"], p["href"]] for p in MODEL["public_nav"]] + [["Open", "/t"], ["Sign in", "/login"]]
        await shot(pg, "shell-public.png")
    run(browsers, body, "signed=0")


def test_a_phone_draws_the_phone_chrome_and_never_scrolls_sideways(browsers):
    async def body(pg):
        await icons(pg)
        got = await ev(pg, """{ wide: document.documentElement.scrollWidth <= innerWidth, labels: [...R.querySelectorAll('.dsh-ml')].every((l) => getComputedStyle(l).display === 'none'),
          name: getComputedStyle(R.querySelector('.dsh-bar .dsh-name')).display, uname: getComputedStyle(R.querySelector('.dsh-uname')).display,
          tabs: getComputedStyle(R.querySelector('.dsh-tabs')).overflowX, findRow: R.querySelector('.dsh-find').getBoundingClientRect().top > R.querySelector('.dsh-brand').getBoundingClientRect().bottom - 4 }""")
        assert got == {"wide": True, "labels": True, "name": "flex", "uname": "none", "tabs": "auto", "findRow": True}   # no mark: the name stays the brand
        await pg.click(".dsh-mbtn >> nth=1")
        box = await ev(pg, "(() => { const r = R.querySelector('.dsh-open .dsh-mega').getBoundingClientRect(); return [Math.round(r.left), Math.round(innerWidth - r.right), r.height <= innerHeight]; })()")
        assert box == [16, 16, True]
        assert await pg.evaluate("document.documentElement.scrollWidth <= innerWidth")
        await shot(pg, "shell-phone-menu.png")
        await pg.keyboard.press("Escape")
        await pg.click(".dsh-user")
        box = await ev(pg, "(() => { const r = R.querySelector('.dsh-open .dsh-panel').getBoundingClientRect(); return [Math.round(r.left), Math.round(innerWidth - r.right)]; })()")
        assert box == [16, 16]
        # a tool the phone's model leaves out is not drawn on a phone
        await pg.evaluate("(() => { const m = JSON.parse(JSON.stringify(window.__shell.model)); m.phone.tools = m.phone.tools.filter((t) => t !== 'packs'); window.__shell.shell.update({ model: m }); })()")
        assert await ev(pg, "getComputedStyle(R.querySelector('[data-sh-tool=packs]')).display") == "none"
        await pg.evaluate("window.__shell.mount({ mark: (d) => d.createElementNS('http://www.w3.org/2000/svg', 'svg') })")   # with the host's mark, a phone keeps the mark alone
        assert await ev(pg, "[getComputedStyle(R.querySelector('.dsh-bar .dsh-name')).display, !!R.querySelector('.dsh-brand > svg')]") == ["none", True]
        assert await pg.evaluate("document.documentElement.scrollWidth <= innerWidth")
    run(browsers, body, width=390, height=844)


def test_landmarks_names_and_the_skip_link(browsers):
    async def body(pg):
        a11y = await ev(pg, """(() => {
          const named = (el) => (el.getAttribute('aria-label') || [...el.childNodes].filter((n) => !(n.nodeType === 1 && n.getAttribute('aria-hidden') === 'true')).map((n) => n.textContent).join('').trim() || el.getAttribute('title') || '');
          const ids = [...R.querySelectorAll('[id]')].map((e) => e.id);
          return { banner: R.querySelectorAll('header[role=banner]').length, main: R.querySelectorAll('main').length, info: R.querySelectorAll('footer[role=contentinfo]').length,
            search: R.querySelectorAll('[role=search]').length, navs: [...R.querySelectorAll('nav')].map((n) => n.getAttribute('aria-label')),
            unnamed: [...R.querySelectorAll('button, a[href], input:not([type=hidden])')].filter((b) => !(b.labels && b.labels.length) && !named(b)).map((b) => b.outerHTML.slice(0, 80)),
            dupes: ids.filter((x, i) => ids.indexOf(x) !== i), dangling: [...R.querySelectorAll('[aria-controls]')].filter((b) => !document.getElementById(b.getAttribute('aria-controls'))).length,
            hidden: [...R.querySelectorAll('.dsh-ic')].every((i) => i.getAttribute('aria-hidden') === 'true') }; })()""")
        assert (a11y["banner"], a11y["main"], a11y["info"], a11y["search"]) == (1, 1, 1, 1)
        assert a11y["navs"] == ["Main", "Breadcrumb", "Sections"] or a11y["navs"] == ["Main", "Sections", "Breadcrumb"]
        assert a11y["unnamed"] == [] and a11y["dupes"] == [] and a11y["dangling"] == 0 and a11y["hidden"]
        await pg.keyboard.press("Tab")                                                   # the skip link is the first stop and takes the focus to the main region
        assert await pg.evaluate("[document.activeElement.className, document.activeElement.textContent]") == ["dsh-skip", "Skip to content"]
        await pg.keyboard.press("Enter")
        assert await pg.evaluate("document.activeElement.tagName") == "MAIN"
    run(browsers, body, "page=1")


def test_the_element_draws_the_model_and_its_events_are_dom_events(browsers):
    async def body(pg):
        got = await pg.evaluate("""() => new Promise((done) => {
          const el = document.createElement('elements-shell'), seen = [];
          el.innerHTML = '<p id="hx-own">Own</p>';
          el.addEventListener('drishti:shell-theme', (e) => { seen.push(e.detail.theme); e.preventDefault(); });
          el.addEventListener('drishti:ready', () => {
            el.querySelector('[data-theme-choice=green]').click();
            const theme = document.documentElement.getAttribute('data-theme');
            el.setAttribute('mode', 'bare');
            done({ seen: seen, theme: theme, own: !!el.querySelector('main #hx-own'), mode: el.querySelector('.dsh').dataset.mode, shell: !!el.shell });
          });
          document.body.appendChild(el);
          el.options = { routes: window.__shell.routes };
          el.model = window.__shell.model;
        })""")
        assert got == {"seen": ["green"], "theme": "terminal", "own": True, "mode": "bare", "shell": True}       # a cancelled theme event keeps the theme
    run(browsers, body)


def test_a_host_icon_font_draws_the_model_s_icons(browsers):
    async def body(pg):
        await pg.evaluate("window.__shell.mount({ icon: 'bi bi-' })")
        got = await ev(pg, "[R.querySelector('.dsh-mbtn i').className, R.querySelectorAll('.dsh-ic[data-icon]').length, R.querySelector('.dsh-mbtn i').getAttribute('aria-hidden')]")
        assert got == ["dsh-ic bi bi-" + MODEL["menus"][0]["icon"], 0, "true"]
    run(browsers, body)


# ---- the host's own chrome of the same model -------------------------------------------------------------------------------------------------------------------
# What the host's server drew for this model (its skip link, top bar, section tabs and footer), read with no script and no style, against the Shell's drawing:
# the landmarks, the names of the buttons, the addresses of the links and the labels of the fields. The Shell draws every one of them, apart from these
# (each with its reason); anything else missing fails.
ACCEPTED = {
    "button:Go": "the host's business date has a Go button inside <noscript> for a browser without script; the Shell is script",
}
SIGNATURE = """(root) => {
  const named = (el) => (el.getAttribute('aria-label') || [...el.childNodes].filter((n) => !(n.nodeType === 1 && n.getAttribute('aria-hidden') === 'true')).map((n) => n.textContent).join('').replace(/\\s+/g, ' ').trim() || el.getAttribute('title') || '');
  const out = new Set();
  root.querySelectorAll('header, footer, nav, main, [role=search], [role=banner], [role=contentinfo], form').forEach((l) => {
    const r = l.getAttribute('role') || { header: 'banner', footer: 'contentinfo', nav: 'navigation', main: 'main', form: 'form' }[l.tagName.toLowerCase()];
    out.add('landmark:' + r + (r === 'navigation' && l.getAttribute('aria-label') === 'Main' ? ':Main' : '')); });
  root.querySelectorAll('button').forEach((b) => out.add('button:' + named(b)));
  root.querySelectorAll('a[href]').forEach((a) => out.add('link:' + a.getAttribute('href').replace(/^\\/(\\?|$)/, '/$1').split('&amp;').join('&')));
  root.querySelectorAll('input:not([type=hidden])').forEach((i) => { const l = i.labels && i.labels[0]; out.add('field:' + i.type + ':' + (l ? l.textContent.trim() : named(i))); });
  return [...out].sort(); }"""


@pytest.mark.parametrize("page,path", [("admin", "/admin/users"), ("rail", "/bi/w/me")])
def test_the_shell_draws_everything_the_host_s_own_chrome_draws(browsers, page, path):
    host = (SUPPORT / "drishti_shell-chrome.html").read_text(encoding="utf-8")

    async def body(pg):
        theirs = await pg.evaluate("""([html, id, sig]) => { const d = new DOMParser().parseFromString(html, 'text/html'), t = d.getElementById(id), b = d.createElement('div');
          b.appendChild(t.content.cloneNode(true)); d.body.replaceChildren(b); return (0, eval)(sig)(b); }""", [host, page, SIGNATURE])
        await pg.evaluate("(p) => window.__shell.mount({ mainId: 'main', model: Object.assign({}, window.__shell.model, { path: p }) })", path)   # the host's scripts name its main region
        ours = await pg.evaluate("(sig) => (0, eval)(sig)(document.querySelector('.dsh'))", SIGNATURE)
        missing = sorted(set(theirs) - set(ours) - set(ACCEPTED))
        assert len(theirs) > 120
        assert missing == [], missing
    run(browsers, body)
