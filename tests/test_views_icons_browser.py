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

"""The one icon library (drishti-views' icons part, Bootstrap Icons drawn as SVG) in a real browser: a page loads the part only when something draws an icon
and the pages part is not needed for one; each icon is aria-hidden beside its words and takes the colour of the text in the light and the dark theme; a name the
part does not have draws nothing and keeps the words; the Shell draws a Bootstrap Icons id as that glyph (no icon font in its default); a host page draws one
with iconEl(name). The static checks of the data (the table, its Rachana copy, the old 89 names) are in test_elements_icons.py."""
import json
from pathlib import Path

import pytest
import test_views_shell_browser as SH
from test_views_browser import ev, run
from test_views_pages_browser import kv, no_issues, paint, panel

pytestmark = pytest.mark.spread

TABLE = json.loads((Path(__file__).parent / "support" / "rachana_icons.json").read_text(encoding="utf-8"))
RES = "performance.getEntriesByType('resource').map((e) => e.name.split('/').pop().split('?')[0])"


def test_a_page_with_no_icon_never_loads_the_icons_part_and_one_icon_loads_it_once_without_the_pages_part(browsers):
    async def body(pg):
        await paint(pg, [kv("plain")])
        assert "drishti_icons.js" not in await pg.evaluate(RES)
        await paint(pg, [kv("a", icon="limit"), kv("b", icon="breach"), kv("c", icon="gene")])
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelectorAll('svg[data-icon]').length >= 3", timeout=15000)
        loaded = await pg.evaluate(RES)
        assert loaded.count("drishti_icons.js") == 1
        assert "drishti_views_pages.js" not in loaded and "drishti_views-pages.js" not in loaded                                    # the painter asks the icons part directly
        assert await ev(pg, "[...R.querySelectorAll('svg[data-icon]')].map((s) => s.dataset.icon).sort()") == ["breach", "gene", "limit"]
        assert await no_issues(pg) == 0, await no_issues(pg)
    run(browsers, body, "view=V001")


@pytest.mark.parametrize("theme", ["light", "dark"])
def test_an_icon_is_aria_hidden_beside_its_words_and_takes_the_text_colour_in_both_themes(browsers, theme):
    async def body(pg):
        await pg.evaluate("(t) => document.documentElement.setAttribute('data-theme', t)", theme)
        act = {"id": "go", "label": "Export", "icon": "download", "effects": []}
        await paint(pg, [kv("with words", icon="counterparty", actions=[act])])
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelectorAll('svg[data-icon]').length >= 2", timeout=15000)
        got = await ev(pg, """(() => { const t = R.querySelector('.dv-panel-title'), s = t.querySelector('svg'), b = R.querySelector('[data-action=go]'), bs = b.querySelector('svg');
          const fill = (e) => getComputedStyle(e.querySelector('path')).fill, col = (e) => getComputedStyle(e).color;
          return { title: t.textContent, hidden: [s.getAttribute('aria-hidden'), s.getAttribute('focusable'), s.parentElement.getAttribute('aria-hidden')],
            box: s.getAttribute('viewBox'), size: [s.getBoundingClientRect().width, s.getBoundingClientRect().height], same: [fill(s) === col(t), fill(bs) === col(b)],
            colour: col(t), btn: b.textContent, fonts: R.querySelectorAll('i.bi, [class*="bi-"]').length, d: s.querySelector('path').getAttribute('d').length }; })()""")
        assert got["title"] == "with words" and got["btn"] == "Export"                  # the words stay the name
        assert got["hidden"] == ["true", "false", "true"] and got["box"] == "0 0 16 16"
        assert got["same"] == [True, True] and got["colour"] not in ("", "rgba(0, 0, 0, 0)")
        assert 8 < got["size"][0] < 40 and got["size"][0] == got["size"][1] and got["d"] > 30 and got["fonts"] == 0
        assert await no_issues(pg) == 0, await no_issues(pg)
    run(browsers, body, "view=V001")


def test_a_name_the_part_does_not_have_draws_nothing_and_the_words_stay(browsers):
    async def body(pg):
        await paint(pg, [kv("nothing", icon="not-an-icon"), kv("known", icon="alert-triangle")])
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelectorAll('svg[data-icon]').length >= 1", timeout=15000)
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelectorAll('.dv-panel-title .dv-ic').length === 1", timeout=15000)
        got = await ev(pg, "[...R.querySelectorAll('.dv-panel-title')].map((t) => [t.textContent, t.querySelectorAll('svg').length])")
        assert got == [["nothing", 0], ["known", 1]]
    run(browsers, body, "view=V001")


def test_a_host_page_draws_an_icon_with_iconel_and_an_unknown_name_gives_null(browsers):
    async def body(pg):
        got = await pg.evaluate("""async () => { const C = window.Drishti.elements.core, I = await C.loadPart('drishti-views', 'icons');
          const a = I.iconEl('limit'), b = I.iconEl('gear-wide-connected'), slot = document.createElement('span'), none = document.createElement('span');
          document.body.append(slot, none);
          return { limit: [a.tagName.toLowerCase(), a.getAttribute('aria-hidden'), a.getAttribute('fill'), a.dataset.icon], id: b && b.dataset.icon, nope: I.iconEl('nope'), empty: I.iconEl(''),
            slot: I.icon(slot, 'trade'), slotSvg: slot.querySelectorAll('svg').length, none: I.icon(none, 'nope'), noneStill: document.body.contains(none),
            names: I.ICON_NAMES.length, ids: I.ICON_IDS.length, has: [I.hasIcon('limit'), I.hasIcon('speedometer2'), I.hasIcon('zzz')], table: I.iconId('limit') }; }""")
        assert got["limit"] == ["svg", "true", "currentColor", "limit"] and got["id"] == "gear-wide-connected"
        assert got["nope"] is None and got["empty"] is None
        assert got["slot"] is True and got["slotSvg"] == 1 and got["none"] is False and got["noneStill"] is False     # the unknown name removes its slot
        assert got["names"] == len(TABLE["icons"]) and got["ids"] >= got["names"] - 5 and got["has"] == [True, True, False] and got["table"] == "speedometer2"
    run(browsers, body, "view=V001")


def test_every_name_of_the_table_draws_the_glyph_of_its_bootstrap_id(browsers):
    async def body(pg):
        got = await pg.evaluate("""async (t) => { const I = await window.Drishti.elements.core.loadPart('drishti-views', 'icons'), bad = [];
          Object.keys(t).forEach((n) => { const s = I.iconEl(n); if (!s || I.iconId(n) !== t[n] || !s.querySelector('path').getAttribute('d')) { bad.push(n); } });
          return bad; }""", TABLE["table"])
        assert got == []
    run(browsers, body, "view=V001")


# ---- the Shell ---------------------------------------------------------------------------------------------------------------------------------------------


def test_the_shell_draws_the_models_icon_names_as_svg_by_name_or_id_and_loads_the_icons_part(browsers):
    async def body(pg):
        await SH.icons(pg)
        got = await SH.ev(pg, """(() => ({ fonts: R.querySelectorAll('i.bi, [class*="bi-"]').length, svgs: R.querySelectorAll('.dsh-ic svg').length,
          hidden: [...R.querySelectorAll('.dsh-ic svg')].every((s) => s.getAttribute('aria-hidden') === 'true' && s.parentElement.getAttribute('aria-hidden') === 'true'),
          ids: [...new Set([...R.querySelectorAll('.dsh-ic[data-icon]')].map((s) => s.dataset.icon))] }))()""")
        assert got["fonts"] == 0 and got["svgs"] > 50 and got["hidden"]
        names = await pg.evaluate("""async (ids) => { const I = await window.Drishti.elements.core.loadPart('drishti-views', 'icons'), root = document.querySelector('.dsh');
          return ids.filter((n) => I.hasIcon(n)).map((n) => [n, [...root.querySelectorAll('.dsh-ic[data-icon="' + n + '"] svg path')].every((p) => p.getAttribute('d') === I.iconEl(n).querySelector('path').getAttribute('d'))]); }""", got["ids"])
        assert names and all(ok for _, ok in names), names                              # a name draws its own glyph, not the nearest of the set
        loaded = await pg.evaluate(RES)
        assert loaded.count("drishti_icons.js") == 1 and "drishti_views_pages.js" not in loaded and "drishti_views-pages.js" not in loaded
    SH.run(browsers, body)


def test_the_shell_with_a_host_icon_font_still_draws_the_font_and_loads_no_icons_part(browsers):
    async def body(pg):
        await pg.evaluate("window.__shell.mount({ icon: 'bi bi-' })")
        got = await SH.ev(pg, "[R.querySelectorAll('i.dsh-ic.bi').length, R.querySelectorAll('.dsh-ic svg').length]")
        assert got[0] > 20 and got[1] == 0
    SH.run(browsers, body)
