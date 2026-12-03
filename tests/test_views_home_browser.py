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
"""drishti-views' dense screens in a real browser (a role Home: layout.density "compact", layout.large and the place hints present,
draw and rows), against the views harness under its strict CSP:

* the dense view: tiles (one per row, a sparkline, a clickable tile firing its row's effects), a slim line, a launch bar of chips (a
  click fires the row's effects and a pick raises the pick event), drawn cells (a sparkline, a bullet filled to its ratio, a strip of
  250 marks and one of 14 squares, a chip, a toned text), a capped table that scrolls inside, an empty table drawn as one line;
* the large picture from 1600 px (an area only it names drawn), the main picture below it, nothing sideways at 390 px; both themes."""
import pytest

from test_views_browser import ORIGIN, PAGE, READY, ev, frame, router, shot

pytestmark = pytest.mark.spread

ROWS_250 = " ".join("1" if i in (3, 90, 200) else "0" for i in range(250))
FIRE = [{"do": "notify", "text": "opened", "tone": "ok"}]


def cell(text, tone=None):
    c = {"text": text}
    if tone:
        c["tone"] = tone
    return c


HOME = {
    "contract": "1.2", "ref": {"kind": "home", "id": "risk"}, "title": {"pill": "Home", "id": "Risk"}, "strip": [], "keys": [],
    "panels": [
        {"id": "kpi", "kind": "table", "title": "Key figures", "data": {"columns": ["Figure", "Value", "Change", "Trend", "Note", "Use"], "numeric": [False, True, True, False, False, False], "rows": [
            {"cells": [cell("VaR 99% 1d"), cell("42.1m"), cell("+6.2m pos"), cell("40 41 39 42 42.1"), cell("limit 60m"), cell("0.7 ok")], "on": {"row-click": FIRE}},
            {"cells": [cell("ES 97.5%"), cell("55.0m"), cell("-1.0m", "neg"), cell("50 52 55"), cell("")]},
            {"cells": [cell("Breaches"), cell("3", "bad"), cell("+1"), cell("1 1 2 3"), cell("250 days")]}]}},
        {"id": "status", "kind": "table", "title": "Status", "data": {"columns": ["What", "Value", "State"], "rows": [
            {"cells": [cell("Business date"), cell("2026-11-30")]},
            {"cells": [cell("Feeds"), cell("12 of 12"), cell("Fresh ok")]}]}},
        {"id": "var", "kind": "table", "title": "VaR by desk", "data": {"columns": ["Desk", "VaR", "Δ", "30d", "Use", "State", "Days"], "numeric": [False, True, True, False, False, False, False], "rows": [
            {"cells": [cell("Rates"), cell("18.2m"), cell("+2.1m pos"), cell("15 16 18 18.2"), cell("0.94 warn"), cell("Near warn"), cell("ok ok warn ok ok ok bad ok ok ok ok ok none ok")]},
            {"cells": [cell("FX"), cell("9.0m"), cell("-0.4m neg"), cell("not a spark"), cell("1.2"), cell("Breach bad"), cell("ok")]},
            {"cells": [cell("Credit"), cell("7.7m"), cell("0"), cell("7 7 7.7"), cell("0.5"), cell("Fine"), cell("ok")]},
            {"cells": [cell("Equity"), cell("5.1m"), cell("0"), cell("5 5 5.1"), cell("0.3"), cell("Fine"), cell("ok")]}]}},
        {"id": "bt", "kind": "table", "title": "Backtest", "data": {"columns": ["Scope", "250 days"], "rows": [{"cells": [cell("Firm"), cell(ROWS_250)]}]}},
        {"id": "none", "kind": "table", "title": "Exceptions", "data": {"columns": ["Severity", "What"], "rows": [], "emptyLabel": "No exceptions today"}},
        {"id": "go", "kind": "table", "title": "Go to", "data": {"columns": ["Command"], "rows": [
            {"cells": [cell("VAR DESK")], "on": {"row-click": FIRE}}, {"cells": [cell("EXP")], "pick": "EXP"}, {"cells": [cell("HELP")]}]}}],
    "layout": {
        "density": "compact",
        "areas": ["status status", "kpi kpi", "var none", "bt bt", "go go"], "columns": [2, 1],
        "large": {"areas": ["status status status", "kpi kpi kpi", "var none side", "go go go"], "columns": [2, 1, 1]},
        "place": {
            "status": {"area": "status", "present": "line", "draw": {"State": "chip"}},
            "kpi": {"area": "kpi", "present": "tiles", "draw": {"Trend": "spark", "Change": "toned", "Use": "bullet"}},
            "var": {"area": "var", "rows": 2, "draw": {"30d": "spark", "Use": "bullet", "State": "chip", "Days": "strip", "Δ": "toned"}},
            "bt": {"area": "side", "draw": {"250 days": "strip"}},
            "none": {"area": "none"},
            "go": {"area": "go", "present": "chips"}}}}

PAINT = """async (vm) => {
  window.__n = [];
  await window.__harness.paint(vm, { host: { notify: (e) => window.__n.push(e.text || (e.effect && e.effect.text) || 'notify'), allowed: () => true } });
}"""


def home(browsers, body, width, query=""):
    async def go():
        async with browsers.page(width, 900, route=router()) as pg:
            await pg.goto(ORIGIN + PAGE + "?view=V001" + query)
            await pg.wait_for_function(READY, timeout=30000)
            await pg.evaluate(PAINT, HOME)
            await frame(pg)
            await frame(pg)
            await body(pg)
            assert pg.errors == [], pg.errors
            assert await pg.evaluate("window.__csp") == []
    browsers.run(go(), timeout=120)


def test_a_dense_home_draws_tiles_a_line_chips_and_drawn_cells_in_both_themes(browsers):
    async def body(pg):
        got = await ev(pg, """{ dense: R.querySelector('.dv-view').classList.contains('dv-dense'),
            tiles: R.querySelectorAll('[data-panel=kpi] .dv-tile').length,
            tileSpark: R.querySelectorAll('[data-panel=kpi] .dv-tile svg.dv-spark').length,
            tileBullet: R.querySelectorAll('[data-panel=kpi] .dv-tile .dv-cbul').length,
            label: R.querySelector('[data-panel=kpi] .dv-tile-l').textContent,
            value: R.querySelector('[data-panel=kpi] .dv-tile-v').textContent,
            change: [R.querySelector('[data-panel=kpi] .dv-tile-d').textContent, R.querySelector('[data-panel=kpi] .dv-tile-d .dv-cell').className],
            caption: R.querySelector('[data-panel=kpi] .dv-tile-c').textContent,
            bare: [...R.querySelectorAll('.dv-bare')].map((p) => p.dataset.panel),
            titleHidden: R.querySelector('[data-panel=kpi] .dv-panel-h').getBoundingClientRect().height <= 1,
            name: R.getElementById(R.querySelector('[data-panel=kpi]').getAttribute('aria-labelledby')).textContent,
            tileH: R.querySelector('[data-panel=kpi] .dv-tile').getBoundingClientRect().height,
            line: [...R.querySelectorAll('[data-panel=status] .dv-line-item')].map((i) => i.textContent),
            lineH: R.querySelector('[data-panel=status] .dv-line').getBoundingClientRect().height,
            dot: R.querySelectorAll('[data-panel=status] .dv-dot').length,
            chips: [...R.querySelectorAll('[data-panel=go] .dv-lchip')].map((c) => [c.textContent, c.getAttribute('role')]),
            chipsLabel: R.querySelector('[data-panel=go] .dv-chips-label').textContent,
            spark: [R.querySelectorAll('[data-panel=var] td svg.dv-spark').length, R.querySelector('[data-panel=var] td svg.dv-spark').getAttribute('aria-label'),
              R.querySelector('[data-panel=var] tr:nth-child(2) td:nth-child(4)').textContent],
            bullet: [...R.querySelectorAll('[data-panel=var] .dv-cbul')].map((b) => Math.round(b.querySelector('.dv-cbul-fill').getBoundingClientRect().width / b.clientWidth * 100)),
            over: R.querySelectorAll('[data-panel=var] .dv-cbul-over').length,
            pct: R.querySelector('[data-panel=var] .dv-cbul-pct').textContent,
            chip: [R.querySelector('[data-panel=var] tr:nth-child(2) .dv-cchip').textContent, R.querySelector('[data-panel=var] tr:nth-child(2) .dv-draw-chip').className],
            toned: [R.querySelector('[data-panel=var] .dv-draw-toned').textContent, R.querySelector('[data-panel=var] .dv-draw-toned').className],
            squares: [R.querySelectorAll('[data-panel=var] tr:first-child .dv-tstrip-sq .dv-tk').length, R.querySelector('[data-panel=var] .dv-tstrip-sq .dv-tk').getBoundingClientRect().width],
            strip: [R.querySelectorAll('[data-panel=bt] .dv-tstrip .dv-tk').length, R.querySelectorAll('[data-panel=bt] .dv-tk-bad').length, R.querySelector('[data-panel=bt] .dv-tstrip').getAttribute('aria-label')],
            rowH: R.querySelector('[data-panel=var] tbody tr').getBoundingClientRect().height,
            capped: (() => { const s = R.querySelector('[data-panel=var] .dv-tbl-scroll'); return [s.classList.contains('dv-rows-cap'), s.scrollHeight > s.clientHeight + 4]; })() }""")
        assert got["dense"] is True
        assert got["tiles"] == 3 and got["tileSpark"] == 3 and got["tileBullet"] == 1
        assert got["label"] == "VaR 99% 1d" and got["value"] == "42.1m"
        assert got["change"][0] == "+6.2m" and "dv-t-pos" in got["change"][1]
        assert got["caption"] == "limit 60m"
        assert sorted(got["bare"]) == ["go", "kpi", "status"] and got["titleHidden"] and got["name"] == "Key figures"
        assert 50 <= got["tileH"] <= 90
        assert got["line"] == ["Business date2026-11-30", "Feeds12 of 12Fresh"] and got["dot"] == 1 and got["lineH"] <= 26
        assert got["chips"] == [["VAR DESK", "button"], ["EXP", "button"], ["HELP", None]] and got["chipsLabel"] == "Go to"
        assert got["spark"][0] == 3 and got["spark"][1] == "from 15 to 18.2" and got["spark"][2] == "not a spark"   # a text that does not read is printed
        assert got["bullet"][:3] == [94, 100, 50] and got["over"] == 1 and got["pct"] == "94%"
        assert got["chip"][0] == "Breach" and "dv-t-bad" in got["chip"][1]
        assert got["toned"][0] == "+2.1m" and "dv-t-pos" in got["toned"][1] and "dv-chip" not in got["toned"][1]
        assert got["squares"][0] == 14 and 9 <= got["squares"][1] <= 11
        assert got["strip"] == [250, 3, "3 of 250 bad"]
        assert 18 <= got["rowH"] <= 24
        assert got["capped"] == [True, True]
        empty = await ev(pg, """(() => { const p = R.querySelector('[data-panel=none]'); return { h: p.getBoundingClientRect().height,
            words: p.querySelector('.dv-empty-row').textContent, head: getComputedStyle(p.querySelector('thead')).display }; })()""")
        assert empty["words"] == "No exceptions today" and empty["head"] == "none" and empty["h"] <= 60
        # the clicks: a tile and a chip with effects fire them; a chip with a pick raises the pick event; Enter on a tile too
        await pg.evaluate("() => { const R = document.getElementById('hx-view').shadowRoot; R.querySelector('[data-panel=go] .dv-lchip').click(); R.querySelector('[data-panel=go] .dv-lchip[data-pick]').click(); }")
        await pg.wait_for_function("() => window.__n.length >= 1")
        await ev(pg, "R.querySelector('[data-panel=kpi] .dv-tile.dv-pick').focus()")
        await pg.keyboard.press("Enter")
        await pg.wait_for_function("() => window.__n.length >= 2")
        assert await pg.evaluate("window.__harness.events.filter((e) => e.type === 'pick').map((e) => e.detail)") == ["EXP"]
        await shot(pg, "views-home-dense-dark.png")
        look = "getComputedStyle(R.querySelector('[data-panel=kpi] .dv-tile')).backgroundColor"
        dark = await ev(pg, look)
        await pg.evaluate("document.documentElement.setAttribute('data-theme', 'light')")
        await frame(pg)
        assert await ev(pg, look) != dark
        assert await ev(pg, "R.querySelectorAll('[data-panel=kpi] .dv-tile').length") == 3
        await shot(pg, "views-home-dense-light.png")
    home(browsers, body, 1400, "&width=1300")


def test_the_large_picture_from_1600_px_the_main_below_it_and_nothing_sideways_on_a_phone(browsers):
    async def large(pg):
        got = await ev(pg, """{ cls: R.querySelector('.dv-grid').className, cols: getComputedStyle(R.querySelector('.dv-grid')).gridTemplateColumns.split(' ').length,
            side: [R.querySelector('[data-area=side]').hidden, [...R.querySelectorAll('[data-area=side] .dv-panel')].map((p) => p.dataset.panel)],
            btTop: R.querySelector('[data-panel=bt]').getBoundingClientRect().top, varTop: R.querySelector('[data-panel=var]').getBoundingClientRect().top }""")
        assert "dv-large" in got["cls"] and got["cols"] == 3
        assert got["side"] == [False, ["bt"]] and abs(got["btTop"] - got["varTop"]) < 2      # beside the desks, in the area only the large picture names
        await pg.evaluate("document.getElementById('hx-view').style.setProperty('width', '1300px')")       # narrower again: the main picture
        await frame(pg)
        await frame(pg)
        back = await ev(pg, """{ cols: getComputedStyle(R.querySelector('.dv-grid')).gridTemplateColumns.split(' ').length, large: R.querySelector('.dv-grid').classList.contains('dv-large'),
            bt: R.querySelector('[data-area=bt]').hidden, shown: R.querySelector('[data-panel=bt]').getBoundingClientRect().height > 0 }""")
        assert back == {"cols": 2, "large": False, "bt": False, "shown": True}
    home(browsers, large, 1800, "&width=1700")

    async def wide(pg):
        got = await ev(pg, """{ cls: R.querySelector('.dv-grid').className, cols: getComputedStyle(R.querySelector('.dv-grid')).gridTemplateColumns.split(' ').length,
            off: R.querySelector('[data-area=side]').classList.contains('dv-off'),
            below: R.querySelector('[data-panel=bt]').getBoundingClientRect().top > R.querySelector('[data-panel=var]').getBoundingClientRect().bottom }""")
        assert "dv-large" not in got["cls"] and got["cols"] == 2 and got["off"] and got["below"]
    home(browsers, wide, 1400, "&width=1300")

    async def phone(pg):
        got = await ev(pg, """{ narrow: R.querySelector('.dv-grid').classList.contains('dv-narrow'),
            sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth || R.querySelector('.dv-view').scrollWidth > R.querySelector('.dv-view').clientWidth,
            tiles: R.querySelectorAll('.dv-tile').length, chipsWrap: R.querySelector('.dv-chips').scrollWidth <= R.querySelector('.dv-chips').clientWidth }""")
        assert got == {"narrow": True, "sideways": False, "tiles": 3, "chipsWrap": True}
    home(browsers, phone, 390)


WHY = "no vector on 2 trades because the scenario file for their book was not loaded on the business date and nothing stood in for it"


def test_a_wrap_column_wraps_every_other_cell_has_its_text_as_a_title_and_a_wide_table_scrolls_inside_its_box(browsers):
    """3.5.2: layout.place[<panel>].wrap lets a free-text column wrap; a cut cell reads in full on hover; the scroll box stays keyboard reachable."""
    import copy
    vm = copy.deepcopy(HOME)
    vm["panels"] = [{"id": "why", "kind": "table", "title": "Why it moved", "data": {"columns": ["Trade", "Incremental VaR", "Why"], "numeric": [False, True, False],
                     "rows": [{"cells": [cell("T-0001 interest rate swap"), cell("1,234,567.00"), cell(WHY)]}]}}]
    vm["layout"] = {"areas": ["why"], "columns": [1], "place": {"why": {"area": "why", "wrap": ["Why"]}}}

    async def go():
        async with browsers.page(420, 900, route=router()) as pg:
            await pg.goto(ORIGIN + PAGE + "?view=V001")
            await pg.wait_for_function(READY, timeout=30000)
            await pg.evaluate(PAINT, vm)
            await frame(pg)
            got = await ev(pg, """(() => { const c = [...R.querySelectorAll('[data-panel=why] tbody td')], s = R.querySelector('[data-panel=why] .dv-tbl-scroll');
              return { ws: c.map((t) => getComputedStyle(t).whiteSpace), titles: c.map((t) => t.title), wrapH: c[2].getBoundingClientRect().height,
                oneLine: (parseFloat(getComputedStyle(c[2]).lineHeight) || 1.3 * parseFloat(getComputedStyle(c[2]).fontSize)), tab: s.getAttribute('tabindex'), box: s.scrollWidth > s.clientWidth,
                cue: getComputedStyle(s).backgroundImage.indexOf('linear-gradient') >= 0, page: document.documentElement.scrollWidth <= window.innerWidth + 1 }; })()""")
            assert got["ws"] == ["nowrap", "nowrap", "normal"]
            assert got["titles"][0] == "T-0001 interest rate swap" and got["titles"][1] == "1,234,567.00" and got["titles"][2] == ""
            assert got["wrapH"] > got["oneLine"] * 1.5
            assert got["tab"] == "0" and got["cue"] and got["page"]
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=120)
