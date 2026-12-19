#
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
"""Brushing, badges and the chip strip of a linked page (drishti-linked, Set 4 then Set 1) in a real browser under the strict CSP, on
tests/support/drishti_linked-brush.html: a line, bars, a table and a scatter over one coordinator, a stub for the server. Checked: a range is brushed from the
keyboard on a chart (arrows, Shift+arrows, Space, Esc) and by the mouse; bars are picked by key and by click, the picked mark carries a left bar and the rest
dim; the other panels say "Filtered by Week W3–W6" and the panel that holds the brush says "Picked"; "re-asking..." shows while the figures come back and the
panel keeps its height; a touch tap picks, a second tap adds, a range needs a long press (a scroll is never a brush); the chip strip is ONE row at phone width
with "+N more" and no wrapping or sideways scroll, a chip says its mode as a glyph and a word, its menu lists "not filtered (no such field)"; the strip is one
tab stop with arrows, Delete moves focus to the next chip; the announcements are one per change with the server's count; the text reads (WCAG AA) in Simple
and Simple dark."""

import json
from pathlib import Path

import pytest

pytestmark = pytest.mark.spread

STATIC = Path(__file__).resolve().parents[1]
ORIGIN = "http://render.test"
PAGE = "/tests/support/drishti_linked-brush.html"
HEADERS = {"content-security-policy": "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:"}
TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "application/javascript", ".json": "application/json"}
READY = "() => window.__harness && window.__harness.ready"
CSP_JS = ("window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));")
ROOT = "(() => { const e = document.getElementById('hx-view'); return e.shadowRoot || e; })()"


def router():
    async def route(r):
        path = r.request.url[len(ORIGIN):].split("?")[0].split("#")[0]
        f = STATIC / path[1:] if path.startswith("/") else None
        if f and f.is_file():
            headers = {"content-type": TYPES.get(f.suffix, "application/octet-stream")}
            if f.suffix == ".html":
                headers.update(HEADERS)
            return await r.fulfill(status=200, body=f.read_bytes(), headers=headers)
        return await r.fulfill(status=404, body="")
    return route



def run(browsers, body, query="", width=1200, height=900):
    async def go():
        async with browsers.page(width, height, route=router()) as pg:
            await pg.add_init_script(CSP_JS)
            await pg.goto(ORIGIN + PAGE + "?" + query)
            await pg.wait_for_function(READY, timeout=30000)
            assert await pg.evaluate("window.__harness.error || null") is None
            await pg.wait_for_function("() => { const r = (document.getElementById('hx-view').shadowRoot || document.getElementById('hx-view')); return r.querySelector('[data-panel=trend] .dl-brush') && r.querySelector('[data-panel=sc] .dl-brush') && window.echarts && window.echarts.getInstanceByDom(r.querySelector('[data-panel=trend] .dv-chart')); }", timeout=30000)
            await body(pg)
            assert pg.errors == [], pg.errors
            assert await pg.evaluate("window.__csp") == []
    browsers.run(go(), timeout=120)


def ev(pg, js):
    return pg.evaluate("() => { const R = " + ROOT + "; return (" + js + "); }")


async def ctxs(pg):
    return await pg.evaluate("() => JSON.parse(JSON.stringify(window.__harness.co.contexts()))")


async def settle(pg, n=1):
    await pg.wait_for_function("() => window.__harness.said.length >= " + str(n), timeout=10000)


def test_a_range_is_brushed_from_the_keyboard_on_a_line_and_the_other_panels_say_so(browsers):
    async def body(pg):
        await ev(pg, "R.querySelector('[data-panel=trend] .dl-brush').focus()")
        for _ in range(2):
            await pg.keyboard.press("ArrowRight")
        assert await ctxs(pg) == {}, "moving picks nothing"
        status = await ev(pg, "R.querySelector('[data-panel=trend] .dl-sr').textContent")
        assert status == "W3, 3 of 26", status
        await pg.keyboard.press("Space")
        for _ in range(3):
            await pg.keyboard.press("Shift+ArrowRight")
        c = await ctxs(pg)
        assert c == {"trend": {"kind": "range", "field": "week", "from": "W3", "to": "W6"}}, c
        assert await ev(pg, "R.querySelector('[data-panel=trend] .dl-sr').textContent") == "Picked W3 to W6"
        await pg.evaluate("window.__harness.co.flush()")                                  # the debounce is held (below): the figures are asked once, for the whole brush
        await pg.wait_for_function("() => window.__harness.said.length && window.__harness.said[window.__harness.said.length - 1].startsWith('Week W3–W6')", timeout=10000)
        said = await pg.evaluate("window.__harness.said")
        assert said[-1] == "Week W3–W6: 3 panels filtered, 7 rows" and all(x.startswith("Week W3–W") for x in said), said
        badges = await ev(pg, "Object.fromEntries([...R.querySelectorAll('.dv-panel')].map((p) => [p.dataset.panel, (p.querySelector('.dl-badge') || {}).textContent || null]))")
        assert badges == {"trend": "Picked: Week W3–W6", "by-country": "Filtered by Week W3–W6", "orders": "Filtered by Week W3–W6", "sc": "Filtered by Week W3–W6"}, badges
        chip = await ev(pg, "[...R.querySelectorAll('.dl-chip')].map((c) => [c.textContent, c.querySelector('.dl-glyph').getAttribute('aria-hidden'), c.querySelector('.dl-mode').textContent])")
        assert chip == [["▽filterWeek W3–W6 · from Weekly cost", "true", "filter"]], chip
        asked = await pg.evaluate("window.__harness.asked.map((a) => a.id).sort()")
        assert asked == ["by-country", "orders", "sc"], "every other panel is asked once; the publisher is not asked by its own brush"
        await pg.keyboard.press("Escape")
        assert await ctxs(pg) == {}
        assert await ev(pg, "R.querySelector('[data-panel=orders] .dl-badge').hidden")
    run(browsers, body, "debounce=3600000")   # the coordinator's 20 ms debounce is held until the test flushes: on a loaded machine the keys came more than 20 ms apart and each was asked and announced alone


def test_a_range_is_dragged_with_the_mouse_and_a_single_click_picks_a_step(browsers):
    async def body(pg):
        box = await ev(pg, "(() => { const r = R.querySelector('[data-panel=trend] .dl-brush').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()")
        x, y, w, h = box
        await pg.mouse.move(x + w * 0.2, y + h / 2); await pg.mouse.down(); await pg.mouse.move(x + w * 0.45, y + h / 2, steps=5)
        assert await ctxs(pg) == {}, "nothing is published while the drag is going on"
        assert await ev(pg, "!R.querySelector('[data-panel=trend] .dl-band').hidden")
        await pg.mouse.up()
        c = (await ctxs(pg))["trend"]
        assert c["kind"] == "range" and c["field"] == "week" and c["from"] != c["to"], c
        a, b = int(c["from"][1:]), int(c["to"][1:])
        assert 3 <= a < b <= 16, c
        await pg.mouse.click(x + w * 0.8, y + h / 2)
        c2 = (await ctxs(pg))["trend"]
        assert c2["from"] == c2["to"] and int(c2["from"][1:]) >= 18, c2
        await pg.mouse.click(x + w * 0.8, y + h / 2)
        assert await ctxs(pg) == {}, "the same step again takes it off"
    run(browsers, body)


@pytest.mark.parametrize("theme", ["simple", "simple-dark"])
def test_a_range_is_dragged_over_the_frames_plot_not_over_a_class_of_one_drawer(browsers, theme):
    """The brush asks the panel's frame for its plot (the element every chart drawer marks `data-dv-plot`): with the drawer's class taken off, the overlay is laid again
    over the marked plot and a drag over the bars of the chart still publishes the range (the report page's drag brush on a drawn chart, in both themes)."""
    async def body(pg):
        marked = await ev(pg, "(() => { const p = R.querySelector('[data-panel=trend] [data-dv-plot]'); p.className = 'some-other-drawer'; const b = window.__harness.lp.brush('trend'); b.detach(); b.sync(); "
                              "const o = R.querySelector('[data-panel=trend] .dl-brush'); return [!!o, o && o.previousElementSibling === p, p.classList.contains('dv-chart')]; })()")
        assert marked == [True, True, False], marked
        x, y, w, h = await ev(pg, "(() => { const r = R.querySelector('[data-panel=trend] .dl-brush').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()")
        await pg.mouse.move(x + w * 0.2, y + h / 2); await pg.mouse.down(); await pg.mouse.move(x + w * 0.5, y + h / 2, steps=5); await pg.mouse.up()
        c = (await ctxs(pg))["trend"]
        assert c["kind"] == "range" and c["field"] == "week" and c["from"] != c["to"], c
        await pg.wait_for_function("() => window.__harness.asked.length >= 3", timeout=10000)
        # the scatter too (the page's drag over points): a rectangle over the marked plot reaches the coordinator, i.e. the page's selection
        marked = await ev(pg, "(() => { const p = R.querySelector('[data-panel=sc] [data-dv-plot]'); p.className = 'some-other-drawer'; const b = window.__harness.lp.brush('sc'); b.detach(); b.sync(); return !!R.querySelector('[data-panel=sc] .dl-brush'); })()")
        assert marked
        x, y, w, h = await ev(pg, "(() => { const r = R.querySelector('[data-panel=sc] .dl-brush').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()")
        await pg.mouse.move(x + w * 0.1, y + h * 0.1); await pg.mouse.down(); await pg.mouse.move(x + w * 0.9, y + h * 0.9, steps=6); await pg.mouse.up()
        t = (await ctxs(pg))["sc"]["tree"]["and"]
        assert [l["field"] for l in t] == ["week", "week", "cost", "cost"], t
    run(browsers, body, "theme=" + theme)


@pytest.mark.parametrize("theme", ["simple", "simple-dark"])
def test_a_range_is_dragged_over_the_bins_of_a_histogram_and_names_the_value_range_of_its_field(browsers, theme):
    """A histogram's bins sit on a value axis: a drag from the third bin to the sixth publishes the range of the field the bins cover, from the third bin's start (20)
    to the sixth bin's end (60), the same range context a line gives (so the coordinator and the report page's selection take it); a click on one bin then picks that bin's own edges."""
    async def body(pg):
        await pg.wait_for_function("() => { const r = (document.getElementById('hx-view').shadowRoot || document.getElementById('hx-view')); return !!r.querySelector('[data-panel=hist] .dl-brush'); }", timeout=20000)
        await ev(pg, "R.querySelector('[data-panel=hist] .dl-brush').scrollIntoView({ block: 'center' })")
        x, y, w, h = await ev(pg, "(() => { const r = R.querySelector('[data-panel=hist] .dl-brush').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()")
        centres = await ev(pg, "(() => { const c = window.echarts.getInstanceByDom(R.querySelector('[data-panel=hist] [data-dv-plot]')); return [2, 5].map((i) => c.convertToPixel({ xAxisIndex: 0 }, i)); })()   /* bins are bands of a category axis (the one chart path): a bin's centre is its position */")
        r0 = await ev(pg, "(() => { const r = R.querySelector('[data-panel=hist] [data-dv-plot]').getBoundingClientRect(); return r.left; })()")
        await pg.mouse.move(r0 + centres[0], y + h / 2); await pg.mouse.down(); await pg.mouse.move(r0 + centres[1], y + h / 2, steps=5); await pg.mouse.up()
        c = (await ctxs(pg))["hist"]
        assert c["kind"] == "range" and c["field"] == "cost" and (c["from"], c["to"]) == (20, 60), c
        # a click on one bin picks it (the fallback of the drag): its own edges
        await pg.mouse.click(r0 + centres[0], y + h / 2)
        c = (await ctxs(pg))["hist"]
        assert (c["from"], c["to"]) == (20, 30), c
    run(browsers, body, "hist=1&theme=" + theme)


def test_bars_are_picked_by_key_and_click_with_a_left_bar_and_the_rest_dim_when_the_page_highlights(browsers):
    async def body(pg):
        await ev(pg, "R.querySelector('[data-panel=by-country] .dv-panel-b').focus()")
        await pg.keyboard.press("ArrowDown"); await pg.keyboard.press("Space")
        c = await ctxs(pg)
        assert c == {"by-country": {"kind": "filter", "tree": {"field": "country", "op": "in", "value": ["DEU"]}}}, c
        rows = await ev(pg, "[...R.querySelectorAll('[data-panel=by-country] .dv-bars > li')].map((l) => [l.classList.contains('dl-picked'), l.classList.contains('dl-dim')])")
        assert rows[1] == [True, False]
        await pg.keyboard.press("ArrowUp"); await pg.keyboard.press("Control+Space")
        assert (await ctxs(pg))["by-country"]["tree"]["value"] == ["FRA", "DEU"], "Ctrl+Space adds"
        bar = await ev(pg, "(() => { const l = R.querySelector('[data-panel=by-country] .dv-bars > li.dl-picked'); const cs = getComputedStyle(l); return { shadow: cs.boxShadow, bold: cs.fontWeight }; })()")
        assert "inset" in bar["shadow"] and int(bar["bold"]) >= 600, bar
        assert await ev(pg, "R.querySelectorAll('[data-panel=by-country] .dv-bars > li')[0].click() || R.querySelector('[data-panel=by-country] .dl-sr').textContent") == "Picked FRA"
        await ev(pg, "R.querySelectorAll('[data-panel=by-country] .dv-bars > li')[1].dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }))")
        assert (await ctxs(pg))["by-country"]["tree"]["value"] == ["FRA", "DEU"], "Shift+click adds"
        dim = await ev(pg, "[...R.querySelectorAll('[data-panel=by-country] .dv-bars > li')].map((l) => l.classList.contains('dl-dim'))")
        assert dim == [False, False]
        await pg.keyboard.press("Escape")
        assert await ctxs(pg) == {}
        # a table row picks by the column the mapping names
        await ev(pg, "R.querySelector('[data-panel=orders] tbody tr').click()")
        c = await ctxs(pg)
        assert c["orders"]["tree"]["field"] == "country", c
    run(browsers, body)


def test_the_country_pick_says_not_filtered_where_the_panel_has_no_such_field_and_the_chip_menu_lists_it(browsers):
    async def body(pg):
        await ev(pg, "R.querySelector('[data-panel=by-country] .dv-panel-b').focus()")
        await pg.keyboard.press("Space")
        await settle(pg)
        badge = await ev(pg, "R.querySelector('[data-panel=sc] .dl-badge').textContent")
        assert badge == "Not filtered by Country (no such field)", badge
        assert await ev(pg, "R.querySelector('[data-panel=by-country] .dl-badge').textContent") == "Picked: Country FRA"
        await ev(pg, "R.querySelector('.dl-chip').focus()")
        await pg.keyboard.press("Enter")
        items = await ev(pg, "[...R.querySelectorAll('.dl-chipmenu li')].map((l) => l.textContent)")
        assert any("Cost by week" in i and "not filtered (no such field)" in i for i in items), items
        assert any("Largest orders" in i and "filtered" in i for i in items), items
        assert await ev(pg, "(R.activeElement || document.activeElement).classList.contains('dl-chipmenu')")
        await pg.keyboard.press("Escape")
        assert await ev(pg, "(R.activeElement || document.activeElement).classList.contains('dl-chip')")
        # the badge is a button that moves focus to the chip
        await ev(pg, "R.querySelector('[data-panel=sc] .dl-badge').click()")
        assert await ev(pg, "(R.activeElement || document.activeElement).classList.contains('dl-chip')")
    run(browsers, body)


def test_re_asking_shows_while_the_figures_come_back_and_the_panel_keeps_its_height(browsers):
    async def body(pg):
        h0 = await ev(pg, "R.querySelector('[data-panel=orders]').getBoundingClientRect().height")
        await ev(pg, "R.querySelector('[data-panel=trend] .dl-brush').focus()")
        await pg.keyboard.press("Space")
        await pg.wait_for_function("() => { const r = (document.getElementById('hx-view').shadowRoot || document.getElementById('hx-view')); const t = r.querySelector('[data-panel=orders] .dl-asking-tag'); return t && !t.hidden; }", timeout=5000)
        s = await ev(pg, "(() => { const p = R.querySelector('[data-panel=orders]'); return { busy: p.querySelector('.dv-panel-b').getAttribute('aria-busy'), text: p.querySelector('.dl-asking-tag').textContent, h: p.getBoundingClientRect().height, self: !!R.querySelector('[data-panel=trend] .dl-asking-tag:not([hidden])') }; })()")
        assert s["busy"] == "true" and s["text"] == "re-asking…" and abs(s["h"] - h0) < 1 and not s["self"], s
        await pg.wait_for_function("() => { const r = (document.getElementById('hx-view').shadowRoot || document.getElementById('hx-view')); return r.querySelector('[data-panel=orders] .dl-asking-tag').hidden; }", timeout=8000)
        assert await ev(pg, "!R.querySelector('[data-panel=orders] .dv-panel-b').hasAttribute('aria-busy')")
        said = await pg.evaluate("window.__harness.said")
        assert len(said) == 1, "one announcement for the change, not one for each panel: %s" % said
    run(browsers, body, "delay=700")


def test_a_scatter_takes_a_rectangle_over_two_fields_by_the_mouse_and_a_run_of_points_by_the_keys(browsers):
    async def body(pg):
        x, y, w, h = await ev(pg, "(() => { const r = R.querySelector('[data-panel=sc] .dl-brush').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()")
        await pg.mouse.move(x + w * 0.1, y + h * 0.1); await pg.mouse.down(); await pg.mouse.move(x + w * 0.9, y + h * 0.9, steps=6); await pg.mouse.up()
        t = (await ctxs(pg))["sc"]["tree"]["and"]
        assert [l["field"] for l in t] == ["week", "week", "cost", "cost"] and [l["op"] for l in t] == ["gte", "lte", "gte", "lte"], t
        assert t[0]["value"] <= t[1]["value"] and t[2]["value"] <= t[3]["value"], t
        assert "Week" in await ev(pg, "R.querySelector('[data-panel=sc] .dl-badge').textContent") and "Cost" in await ev(pg, "R.querySelector('[data-panel=sc] .dl-badge').textContent")
        await ev(pg, "R.querySelector('[data-panel=sc] .dl-brush').focus()")
        await pg.keyboard.press("Escape")
        assert await ctxs(pg) == {}
        await pg.keyboard.press("Space"); await pg.keyboard.press("Shift+ArrowRight")
        t2 = (await ctxs(pg))["sc"]["tree"]["and"]
        assert [t2[0]["value"], t2[1]["value"], t2[2]["value"], t2[3]["value"]] == [1, 3, 4, 9], t2
    run(browsers, body)


def test_a_touch_screen_taps_to_pick_and_adds_with_a_second_tap_and_a_range_needs_a_long_press(browsers):
    async def body(pg):
        await pg.evaluate("""() => { const R = (document.getElementById('hx-view').shadowRoot || document.getElementById('hx-view')); window.__touch = (type, x, y, id) => R.querySelector('[data-panel=trend] .dl-brush').dispatchEvent(new PointerEvent(type, { pointerId: id || 7, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 })); }""")
        box = await ev(pg, "(() => { const r = R.querySelector('[data-panel=trend] .dl-brush').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()")
        x, y, w, h = box
        # a swipe (a scroll) is never a brush
        await pg.evaluate("([x, y]) => { window.__touch('pointerdown', x, y); window.__touch('pointermove', x + 60, y + 4); window.__touch('pointerup', x + 60, y + 4); }", [x + w * 0.3, y + h / 2])
        await pg.wait_for_timeout(600)
        assert await ctxs(pg) == {}
        # a tap picks a step
        await pg.evaluate("([x, y]) => { window.__touch('pointerdown', x, y); window.__touch('pointerup', x, y); }", [x + w * 0.2, y + h / 2])
        c1 = (await ctxs(pg))["trend"]; assert c1["from"] == c1["to"], c1
        # a second tap adds (no modifier key)
        await pg.evaluate("([x, y]) => { window.__touch('pointerdown', x, y); window.__touch('pointerup', x, y); }", [x + w * 0.5, y + h / 2])
        c2 = (await ctxs(pg))["trend"]; assert int(c2["from"][1:]) == int(c1["from"][1:]) and int(c2["to"][1:]) > int(c1["to"][1:]), c2
        assert await ev(pg, "R.querySelector('[data-panel=trend] .dl-brush').classList.contains('dl-touch') && !R.querySelector('[data-panel=trend] .dl-handle').hidden"), "two handles after a touch"
        await ev(pg, "R.querySelector('[data-panel=trend] .dl-brush').focus()"); await pg.keyboard.press("Escape")
        assert await ctxs(pg) == {}
        # a long press then a drag is a range
        await pg.evaluate("([x, y]) => window.__touch('pointerdown', x, y)", [x + w * 0.3, y + h / 2])
        await pg.wait_for_timeout(700)
        assert await ev(pg, "R.querySelector('[data-panel=trend] .dl-brush').classList.contains('dl-armed')")
        await pg.evaluate("([x, y]) => { window.__touch('pointermove', x + 30, y); window.__touch('pointermove', x, y); window.__touch('pointerup', x, y); }", [x + w * 0.6, y + h / 2])
        c3 = (await ctxs(pg))["trend"]
        assert int(c3["to"][1:]) - int(c3["from"][1:]) >= 5, c3
    run(browsers, body)


def test_the_chip_strip_is_one_row_at_phone_width_with_plus_n_more_and_nothing_scrolls_sideways(browsers):
    async def body(pg):
        await pg.evaluate("() => window.__harness.crowd(8)")
        await pg.wait_for_function("() => (document.getElementById('hx-view').shadowRoot || document.getElementById('hx-view')) && true")
        r = await ev(pg, """(() => { const s = R.querySelector('.dl-strip'), chips = [...s.querySelectorAll('.dl-chip')], vis = chips.filter((c) => !c.hidden), more = s.querySelector('.dl-more-btn'), sr = s.getBoundingClientRect();
          return { total: chips.length, visible: vis.length, tops: [...new Set(vis.concat([more], [...s.querySelectorAll('.dl-act')]).filter((e) => !e.hidden).map((e) => Math.round(e.getBoundingClientRect().top)))].length,
            moreText: more.hidden ? null : more.textContent, height: sr.height, wide: document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1, inside: [...s.querySelectorAll('.dl-chip:not([hidden]), .dl-act')].every((e) => e.getBoundingClientRect().right <= sr.right + 1),
            labels: [...s.querySelectorAll('.dl-act')].map((b) => [b.getAttribute('aria-label'), b.getBoundingClientRect().width]) }; })()""")
        assert r["total"] == 8 and 1 <= r["visible"] < 8, r
        assert r["moreText"] == "+%d more" % (8 - r["visible"]), r
        assert r["tops"] <= 2 and r["height"] < 80 and r["wide"] and r["inside"], r
        assert [l[0] for l in r["labels"]] == ["Undo", "Redo", "Clear all"], "the buttons keep their names as icons"
        await ev(pg, "R.querySelector('.dl-more-btn').click()")
        names = await ev(pg, "[...R.querySelectorAll('.dl-hiddenchips li')].map((l) => l.textContent)")
        assert len(names) == 8 - r["visible"] and all("Crowd panel number" in n and ("filter" in n or "highlight" in n) for n in names), names
        pos = await ev(pg, "(() => { const p = R.querySelector('.dl-chipmenu').getBoundingClientRect(); return p.left >= -1 && p.right <= window.innerWidth + 1; })()")
        assert pos, "the list stays inside the phone"
        await pg.keyboard.press("Escape")
        # the strip is one row when it is empty too (a first pick never moves the page)
        await ev(pg, "window.__harness.co.clearGroup()")
        h1 = await ev(pg, "R.querySelector('.dl-strip').getBoundingClientRect().height")
        assert abs(h1 - r["height"]) <= 2 or h1 >= 36, (h1, r["height"])
    run(browsers, body, width=390, height=800)


def test_the_strip_is_one_tab_stop_with_arrows_and_delete_moves_focus_to_the_next_chip(browsers):
    async def body(pg):
        await pg.evaluate("() => { const co = window.__harness.co; co.publish('by-country', Drishti.elements.linked.pickContext(['country'], [['FRA']])); co.publish('trend', Drishti.elements.linked.rangeContext('week', 'W2', 'W5')); }")
        assert await ev(pg, "[...R.querySelectorAll('.dl-strip button')].filter((b) => b.getAttribute('tabindex') === '0').length") == 1
        assert await ev(pg, "R.querySelector('.dl-strip').getAttribute('role')") == "toolbar"
        await ev(pg, "R.querySelector('.dl-chip').focus()")
        await pg.keyboard.press("ArrowRight")
        assert "Week W2–W5" in await ev(pg, "(R.activeElement || document.activeElement).textContent")
        await pg.keyboard.press("ArrowLeft"); await pg.keyboard.press("Delete")
        assert list((await ctxs(pg)).keys()) == ["trend"]
        assert "Week W2–W5" in await ev(pg, "(R.activeElement || document.activeElement).textContent"), "focus went to the next chip"
        await pg.keyboard.press("Control+z")
        assert sorted((await ctxs(pg)).keys()) == ["by-country", "trend"]
        await pg.keyboard.press("Control+y")
        assert list((await ctxs(pg)).keys()) == ["trend"]
        await pg.keyboard.press("Control+z")
        await pg.keyboard.press("Shift+Escape")
        assert await ctxs(pg) == {}
        assert await ev(pg, "!R.querySelector('.dl-hint').hidden") is True
    run(browsers, body, width=1700)


def test_the_page_has_no_reader_filter_highlight_switch_and_every_control_has_a_name(browsers):
    async def body(pg):
        await pg.evaluate("() => window.__harness.crowd(2)")
        names = await ev(pg, "[...R.querySelectorAll('.dl-strip button')].map((b) => (b.getAttribute('aria-label') || b.textContent).trim())")
        assert all(n for n in names), names
        assert not await ev(pg, "!![...R.querySelectorAll('.dl-strip *')].find((e) => /switch|toggle/i.test(e.className + (e.getAttribute('role') || '')))")
        modes = await ev(pg, "[...R.querySelectorAll('.dl-chip')].map((c) => c.querySelector('.dl-mode').textContent)")
        assert modes == ["filter", "highlight"], "the mode comes from the Sutra: " + str(modes)
        brush = await ev(pg, "[R.querySelector('[data-panel=trend] .dl-brush'), R.querySelector('[data-panel=by-country] .dv-panel-b')].map((e) => [e.getAttribute('tabindex'), e.getAttribute('aria-roledescription'), e.getAttribute('aria-label').includes('Space picks')])")
        assert brush == [["0", "brush", True], ["0", "brush", True]], brush
    run(browsers, body)


@pytest.mark.parametrize("theme", ["simple", "simple-dark"])
def test_the_chips_badges_and_dimmed_marks_read_in_simple_and_simple_dark(browsers, theme):
    async def body(pg):
        await pg.evaluate("() => { window.__harness.crowd(2); }")
        await ev(pg, "R.querySelector('[data-panel=trend] .dl-brush').focus()")
        await pg.keyboard.press("Space")
        await ev(pg, "R.querySelector('[data-panel=by-country] .dv-panel-b').focus()")
        await pg.keyboard.press("Space")
        await pg.evaluate("() => { const R = (document.getElementById('hx-view').shadowRoot || document.getElementById('hx-view')); R.querySelectorAll('[data-panel=by-country] .dv-bars > li')[1].classList.add('dl-dim'); }")
        ratios = await ev(pg, """(() => {
          const cv = document.createElement('canvas'); cv.width = cv.height = 1; const c = cv.getContext('2d', { willReadFrequently: true });
          const px = (css, under) => { c.clearRect(0, 0, 1, 1); if (under) { c.fillStyle = under; c.fillRect(0, 0, 1, 1); } c.fillStyle = css; c.fillRect(0, 0, 1, 1); const d = c.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; };
          const lum = (v) => { const f = v.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
          const ground = (e) => { for (let n = e; n && n.nodeType === 1; n = n.parentNode || n.host) { const b = getComputedStyle(n).backgroundColor; if (b && b !== 'rgba(0, 0, 0, 0)') { return b; } } return getComputedStyle(document.body).backgroundColor; };
          const pairs = [...R.querySelectorAll('.dl-chip, .dl-badge:not([hidden]), .dl-act:not(.dl-off), .dl-hint, .dl-more-btn:not([hidden]), .dl-mode')];
          const out = pairs.map((b) => { const cs = getComputedStyle(b), under = px(ground(b.parentNode)), bg = px(cs.backgroundColor === 'rgba(0, 0, 0, 0)' ? 'rgb(' + under.join(',') + ')' : cs.backgroundColor, 'rgb(' + under.join(',') + ')'), fg = px(cs.color, 'rgb(' + bg.join(',') + ')'), a = lum(bg), z = lum(fg); return [(b.className || '').split(' ')[0] + ':' + b.textContent.trim().slice(0, 12), Math.round((Math.max(a, z) + 0.05) / (Math.min(a, z) + 0.05) * 100) / 100]; });
          const dim = R.querySelector('.dv-bars > li.dl-dim'); if (dim) { const cs = getComputedStyle(dim), op = parseFloat(cs.opacity), under = px(ground(dim.parentNode)), fg = px(cs.color, 'rgb(' + under.join(',') + ')'), mixed = fg.map((v, i) => Math.round(v * op + under[i] * (1 - op))), a = lum(mixed), z = lum(under); out.push(['dimmed:' + op, Math.round((Math.max(a, z) + 0.05) / (Math.min(a, z) + 0.05) * 100) / 100]); }
          return out; })()""")
        assert len(ratios) >= 6 and all(r[1] >= 4.5 for r in ratios), [r for r in ratios if r[1] < 4.5] or ratios
        assert any(r[0].startswith("dimmed:") for r in ratios), "the dim is checked too: readable, never looking disabled"
    run(browsers, body, "theme=" + theme)
