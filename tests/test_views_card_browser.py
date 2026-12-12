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
"""The card of a mark (a tooltip page, key `tooltip`, E5-3) and the star menu of bookmarks (key `bookmarks`), contract 1.6 keys carried by the host. At 390 px the card is a bottom
sheet over a scrim (modal, Tab held inside); on a wide screen it is a card anchored to the mark, inside the viewport. It opens from a key press on a mark (never hover alone), has
Drill through (the host effect analytic.goto-page carrying the field) and Close, Filter page only when the host gives one, closes on Escape and gives the focus back. The star is ONE
button in the page header whose menu holds the saved views and Save; arrow keys move. Parchment, Simple and Simple dark."""
import pytest
from test_views_browser import frame, run
from test_views_overlays_browser import PAINT, ev, kv, panel

pytestmark = pytest.mark.spread

THEMES = ["light", "simple", "simple-dark"]
SETUP = """H.options.bookmarks = { list: [{ name: 'Morning view' }, { name: 'Credit watch' }], current: 'Morning view', save: true };
  H.options.host = { run: (e, w) => window.__events.push(['hostrun', e]) };"""


async def paint(pg):
    await pg.evaluate(PAINT.replace("SETUP", SETUP), [[kv("main")], None, SETUP])
    await frame(pg)
    await pg.evaluate("""() => { const b = document.createElement('button'); b.id = 'mark'; b.textContent = 'Credit bar'; b.style.cssText = 'position:fixed;left:200px;top:300px;width:60px;height:40px';
      document.body.appendChild(b); ['card', 'bookmark'].forEach((n) => window.__harness.handle.on(n, (e) => window.__events.push([n, JSON.parse(JSON.stringify(e.detail))]))); }""")


OPEN = """async (o) => { const H = window.__harness.handle, m = document.getElementById('mark'); m.focus();
  await H.markCard({ id: 'tip-desk', title: 'Desk tooltip', mark: { field: 'Desk', value: 'Credit' }, anchor: m, drill: o.drill ? { page: 'trades', field: 'Desk' } : null,
    onFilter: o.filter ? () => window.__events.push(['filtered', 1]) : null, panels: [{ id: 'tip-kv', kind: 'kv', title: 'P&L', empty: false, inferred: False, data: { fields: [{ label: 'P&L', text: '-130' }, { label: 'Limit used', text: '59%' }] } }] }); }""".replace("False", "false")


def names(pg, js):
    return ev(pg, js)


@pytest.mark.parametrize("theme", THEMES)
def test_the_card_is_a_bottom_sheet_on_a_phone(browsers, theme):
    async def body(pg):
        await pg.evaluate(f"document.documentElement.setAttribute('data-theme', '{theme}')")
        await paint(pg)
        await pg.evaluate(OPEN, {"drill": True, "filter": False})
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelector('.dv-card[data-card] .dv-card-body:not([aria-busy])')", timeout=15000)
        got = await ev(pg, """(() => { const c = R.querySelector('.dv-card'), r = c.getBoundingClientRect(), s = getComputedStyle(c);
          return { sheet: c.classList.contains('dv-card-sheet'), modal: c.getAttribute('aria-modal'), role: c.getAttribute('role'), name: R.getElementById(c.getAttribute('aria-labelledby')).textContent,
            bottom: Math.round(r.bottom), vh: innerHeight, left: Math.round(r.left), right: Math.round(r.right), vw: innerWidth, scrim: !!R.querySelector('.dv-card-scrim'),
            buttons: [...c.querySelectorAll('[data-card-action]')].map((b) => [b.dataset.cardAction, b.textContent, Math.round(b.getBoundingClientRect().height)]),
            body: c.querySelector('.dv-card-body').textContent, bg: s.backgroundColor, focus: R.activeElement && R.activeElement.dataset.cardAction }; })()""")
        assert got["sheet"] and got["modal"] == "true" and got["role"] == "dialog" and got["name"] == "Desk tooltip" and got["scrim"]
        assert got["bottom"] == got["vh"] and got["left"] == 0 and got["right"] == got["vw"]
        assert got["buttons"] == [["drill", "Drill through", got["buttons"][0][2]], ["close", "Close", got["buttons"][1][2]]]    # no Filter page without the host's filter
        assert all(b[2] >= 36 for b in got["buttons"]) and "-130" in got["body"] and "59%" in got["body"] and got["focus"] == "drill"
        for _ in range(4):                                                                  # Tab stays in the sheet
            await pg.keyboard.press("Tab")
        assert await ev(pg, "!!R.activeElement && !!R.activeElement.closest('.dv-card')")
        await pg.keyboard.press("Escape")
        await frame(pg)
        assert await ev(pg, "R.querySelector('.dv-card')") is None and await pg.evaluate("document.activeElement.id") == "mark"     # Escape closes, the focus is back on the mark
        await pg.evaluate(OPEN, {"drill": True, "filter": True})
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelector('.dv-card .dv-card-body:not([aria-busy])')")
        assert await ev(pg, "[...R.querySelectorAll('[data-card-action]')].map((b) => b.dataset.cardAction)") == ["drill", "filter", "close"]
        await ev(pg, "R.querySelector('[data-card-action=drill]').click()")
        await frame(pg)
        ran = await pg.evaluate("window.__events.filter((e) => e[0] === 'hostrun').map((e) => e[1])")
        assert ran == [{"do": "host", "action": "analytic.goto-page", "with": {"page": "trades", "field": "Desk", "value": "Credit"}}]
        assert await ev(pg, "R.querySelector('.dv-card')") is None
        assert [e[1]["id"] for e in await pg.evaluate("window.__events.filter((e) => e[0] === 'card')")][-2:] == ["closed", "drill"]
    run(browsers, body, "view=V001", width=390, height=780)


@pytest.mark.parametrize("theme", THEMES)
def test_the_card_is_anchored_to_the_mark_on_a_wide_screen(browsers, theme):
    async def body(pg):
        await pg.evaluate(f"document.documentElement.setAttribute('data-theme', '{theme}')")
        await paint(pg)
        await pg.evaluate(OPEN, {"drill": True, "filter": False})
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelector('.dv-card .dv-card-body:not([aria-busy])')", timeout=15000)
        got = await ev(pg, """(() => { const c = R.querySelector('.dv-card'), r = c.getBoundingClientRect(), m = document.getElementById('mark').getBoundingClientRect();
          return { anchored: c.classList.contains('dv-card-anchored'), modal: c.getAttribute('aria-modal'), scrim: !!R.querySelector('.dv-card-scrim'), left: r.left, top: r.top, right: r.right, bottom: r.bottom,
            mark: [m.left, m.top, m.right, m.bottom], vw: innerWidth, vh: innerHeight }; })()""")
        assert got["anchored"] and got["modal"] == "false" and not got["scrim"]
        assert got["left"] >= got["mark"][2] and abs(got["top"] - got["mark"][1]) < 40                      # beside the mark
        assert got["left"] >= 0 and got["top"] >= 0 and got["right"] <= got["vw"] and got["bottom"] <= got["vh"]
        await pg.mouse.click(900, 700)                                                       # a press outside closes it
        await frame(pg)
        assert await ev(pg, "R.querySelector('.dv-card')") is None
        await pg.evaluate(OPEN, {"drill": False, "filter": False})                                     # no drill-to: Close only
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelector('.dv-card')")
        assert await ev(pg, "[...R.querySelectorAll('[data-card-action]')].map((b) => b.dataset.cardAction)") == ["close"]
        await pg.keyboard.press("Enter")                                                     # Enter on the focused Close
        await frame(pg)
        assert await ev(pg, "R.querySelector('.dv-card')") is None
    run(browsers, body, "view=V001", width=1280, height=800)


@pytest.mark.parametrize("width", [390, 1280])
@pytest.mark.parametrize("theme", THEMES)
def test_one_star_menu_holds_the_bookmarks(browsers, theme, width):
    async def body(pg):
        await pg.evaluate(f"document.documentElement.setAttribute('data-theme', '{theme}')")
        await paint(pg)
        assert await ev(pg, "R.querySelectorAll('.dv-star').length") == 1 and await ev(pg, "!!R.querySelector('.dv-titlebar .dv-star')")
        b = "R.querySelector('.dv-star')"
        assert await ev(pg, b + ".getAttribute('aria-haspopup')") == "menu" and await ev(pg, b + ".getAttribute('aria-label')") == "Bookmarks"
        assert await ev(pg, b + ".getBoundingClientRect().width") >= 24
        await ev(pg, b + ".focus()")
        await pg.keyboard.press("Enter")
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelector('[role=menu]')")
        got = await ev(pg, """(() => { const m = R.querySelector('[role=menu]'), items = [...m.querySelectorAll('[role^=menuitem]')], r = m.getBoundingClientRect();
          return { name: m.getAttribute('aria-label'), items: items.map((i) => [i.textContent, i.getAttribute('aria-checked')]), first: R.activeElement === items[0], inside: r.left >= 0 && r.right <= innerWidth,
            exp: R.querySelector('.dv-star').getAttribute('aria-expanded') }; })()""")
        assert got["name"] == "Bookmarks" and got["exp"] == "true" and got["first"] and got["inside"]
        assert got["items"] == [["Morning view", "true"], ["Credit watch", "false"], ["+ Save current view", None]]
        await pg.keyboard.press("ArrowDown")
        await pg.keyboard.press("Enter")
        await frame(pg)
        assert await pg.evaluate("window.__events.filter((e) => e[0] === 'hostrun').map((e) => e[1])") == [{"do": "host", "action": "analytic.apply-bookmark", "with": {"name": "Credit watch"}}]
        assert await ev(pg, "R.querySelector('[role=menu]')") is None and await ev(pg, "R.activeElement === " + b)
        await pg.keyboard.press("Enter")
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelector('[role=menu]')")
        await pg.keyboard.press("End")
        await pg.keyboard.press("Enter")                                                     # Save current view: the host gets the view state
        await frame(pg)
        saved = await pg.evaluate("window.__events.filter((e) => e[0] === 'bookmark').map((e) => [e[1].action, e[1].name])")
        assert saved == [["apply", "Credit watch"], ["save", "View 3"]]
        await pg.keyboard.press("Enter")
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelector('[role=menu]')")
        await pg.keyboard.press("Escape")
        await frame(pg)
        assert await ev(pg, "R.querySelector('[role=menu]')") is None
    run(browsers, body, "view=V001", width=width, height=780)
