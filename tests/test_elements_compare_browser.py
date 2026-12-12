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

"""The run compare (ELM-025), in a real browser under the strict CSP, on tests/support/drishti_compare.html (two runs of a nightly load, the second after a
fix, started on another day, aligned by id):

* in three themes (simple, simple-dark, light): each pair is a row with its change in words and a mark, a band in the tone of the change, the same span of
  the two runs draws the same bar (the runs line up by their own first start), a span in one run only says "not in this run", a restricted label and figure
  are chips;
* changes only keeps the changed pairs; ] and [ walk the changes with the focus; Enter selects a pair (the event names both spans); zoom moves both waterfalls;
* the table of pairs under the drawing (the text alternative);
* 200 pairs: only the rows in view are made, both waterfalls are as tall as the names;
* on a phone width the page never scrolls sideways (the drawing does) and the keys still work."""

from pathlib import Path

import pytest

pytestmark = pytest.mark.spread

STATIC = Path(__file__).resolve().parents[1]
ORIGIN = "http://render.test"
PAGE = "/tests/support/drishti_compare.html"
HEADERS = {"content-security-policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:"}
TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "application/javascript", ".json": "application/json"}
CSP_JS = ("window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));")
READY = "() => window.__harness && window.__harness.ready && document.querySelector('.dsc-row')"
SETTLE = "() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30))))"
ROWS = "() => Array.from(document.querySelectorAll('.dsc-row')).map((e) => [e.getAttribute('data-change'), e.querySelector('.ds-lab').textContent, e.querySelector('.dsc-change').textContent])"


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


async def opened(pg, query=""):
    await pg.add_init_script(CSP_JS)
    await pg.goto(ORIGIN + PAGE + query)
    await pg.wait_for_function(READY, timeout=30000)
    await pg.evaluate(SETTLE)


def test_each_pair_says_its_change_in_words_a_mark_and_a_tone_in_three_themes(browsers):
    async def go():
        for theme in ("simple", "simple-dark", "light"):
            async with browsers.page(1100, 700, route=router()) as pg:
                await opened(pg, "?theme=" + theme)
                rows = await pg.evaluate(ROWS)
                assert len(rows) == 6, rows
                by = {r[1]: r for r in rows}
                assert by["Read"][0] == "same" and by["Read"][2].strip().endswith("Same")
                assert by["Write"][0] == "changed" and "≠" in by["Write"][2] and "Changed" in by["Write"][2]
                assert by["Index"][0] == "added" and "Added" in by["Index"][2] and by["Retry"][0] == "removed" and "Removed" in by["Retry"][2]
                restricted = await pg.evaluate("() => Array.from(document.querySelectorAll('.dsc-row, .dsc-drow')).filter((e) => /Restricted/.test(e.textContent + (e.innerHTML.match(/aria-label=\"[^\"]*\"/g) || []).join(' '))).length")
                assert restricted >= 2, restricted                                              # the audit span's label and its figure's change are chips
                # the same span of two runs draws the same bar, whatever day it ran
                same = await pg.evaluate("() => { const g = (box, id) => { const r = Array.from(box.querySelectorAll('.ds-b')).find((e) => e.getAttribute('data-id') === id); const b = r && r.querySelector('.ds-bar'); return b && [b.getAttribute('x'), b.getAttribute('width')]; }; const plots = document.querySelectorAll('.dsc-plot'); const ids = Array.from(document.querySelectorAll('.dsc-row')).filter((e) => e.getAttribute('data-change') === 'same').map((e) => e.getAttribute('data-key')); return ids.map((k) => [g(plots[0], k), g(plots[1], k)]); }")
                assert same and all(a and b and a == b for a, b in same), same
                none = await pg.evaluate("() => Array.from(document.querySelectorAll('.dsc-none')).map((e) => e.textContent)")
                assert none == ["not in this run", "not in this run"], none
                assert await pg.evaluate("() => document.querySelectorAll('.dsc-band').length") >= 8      # a band per changed pair in each waterfall
                look = await pg.evaluate("() => { const c = getComputedStyle(document.querySelector('.dsc-row[data-change=\"changed\"]')); const t = getComputedStyle(document.querySelector('.dsc-row[data-change=\"changed\"] .dsc-change')); return [c.backgroundColor, t.color, getComputedStyle(document.querySelector('.dsc-row[data-change=\"same\"] .dsc-change')).color]; }")
                assert look[0] not in ("rgba(0, 0, 0, 0)", "transparent") and look[1] != look[2], look      # a changed row is toned; its word is not the colour of a same one
                chips = await pg.evaluate("() => Array.from(document.querySelectorAll('.dsc-chip')).map((e) => e.textContent)")
                assert any("Changed 3" in c for c in chips) and any("Same 2" in c or "Same 1" in c for c in chips), chips
                assert pg.errors == [], pg.errors
                assert await pg.evaluate("window.__csp") == []
    browsers.run(go(), timeout=240)


def test_changes_only_and_the_keys_walk_the_changes(browsers):
    async def go():
        async with browsers.page(1100, 700, route=router()) as pg:
            await opened(pg)
            total = len(await pg.evaluate(ROWS))
            await pg.click("[data-act='changes-only']")
            await pg.evaluate(SETTLE)
            only = await pg.evaluate(ROWS)
            assert 0 < len(only) < total and all(r[0] != "same" for r in only), only
            assert await pg.get_attribute("[data-act='changes-only']", "aria-pressed") == "true"
            await pg.click("[data-act='changes-only']")
            await pg.evaluate(SETTLE)
            assert len(await pg.evaluate(ROWS)) == total
            await pg.focus(".dsc-row[tabindex='0']")
            await pg.keyboard.press("]")
            first = await pg.evaluate("() => document.activeElement.getAttribute('data-change') + ':' + document.activeElement.querySelector('.ds-lab').textContent")
            await pg.keyboard.press("]")
            second = await pg.evaluate("() => document.activeElement.getAttribute('data-key')")
            await pg.keyboard.press("[")
            back = await pg.evaluate("() => document.activeElement.getAttribute('data-change') + ':' + document.activeElement.querySelector('.ds-lab').textContent")
            assert not first.startswith("same") and back == first and second, (first, second, back)
            await pg.keyboard.press("c")                                         # the key toggles the filter too
            await pg.evaluate(SETTLE)
            assert await pg.evaluate("() => window.__harness.compare.model.changesOnly") is True
            await pg.keyboard.press("c")
            await pg.evaluate(SETTLE)
            await pg.evaluate("() => { window.__events = []; document.addEventListener('drishti:compare-select', (e) => window.__events.push([e.detail.change, e.detail.a && e.detail.a.id, e.detail.b && e.detail.b.id])); }")
            await pg.focus(".dsc-row[tabindex='0']")
            await pg.keyboard.press("ArrowDown")
            await pg.keyboard.press("ArrowDown")
            await pg.keyboard.press("Enter")
            ev = await pg.evaluate("() => window.__events")
            assert len(ev) == 1 and ev[0][0] in ("changed", "same", "added", "removed"), ev
            assert await pg.evaluate("() => document.querySelector('.dsc-row.ds-on') !== null")
            w0 = await pg.evaluate("() => window.__harness.compare.model.window().slice()")
            await pg.click("[data-act='zoom-in']")
            await pg.evaluate(SETTLE)
            w1 = await pg.evaluate("() => window.__harness.compare.model.window().slice()")
            assert w1[1] - w1[0] < w0[1] - w0[0]
            ticks = await pg.evaluate("() => Array.from(document.querySelectorAll('.dsc-haxis')).map((a) => Array.from(a.querySelectorAll('.ds-tl')).map((t) => t.textContent).join('|'))")
            assert ticks[0] == ticks[1] and ticks[0], ticks                     # both waterfalls show the same window
            await pg.click("[data-act='reset']")
            await pg.evaluate("() => { const d = document.querySelector('.ds-alt'); d.open = true; d.dispatchEvent(new Event('toggle')); }")
            await pg.evaluate(SETTLE)
            table = await pg.evaluate("() => Array.from(document.querySelectorAll('.ds-alt tbody tr')).map((r) => r.textContent)")
            assert len(table) == total and any("Changed" in t for t in table) and any("Restricted" in t for t in table), table
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=180)


def test_only_the_rows_in_view_are_made_and_the_waterfalls_scroll_as_one(browsers):
    async def go():
        async with browsers.page(1100, 700, route=router()) as pg:
            await opened(pg, "?many=1")
            made = await pg.evaluate("() => document.querySelectorAll('.dsc-row').length")
            assert 10 < made < 60, made
            heights = await pg.evaluate("() => [document.querySelector('.dsc-names').offsetHeight, ...Array.from(document.querySelectorAll('.dsc-box')).map((b) => b.offsetHeight), document.querySelector('.dsc-deltas').offsetHeight]")
            assert len(set(heights)) == 1 and heights[0] > 4000, heights
            await pg.evaluate("() => { document.querySelector('.ds-scroll').scrollTop = 3000; }")
            await pg.evaluate(SETTLE)
            keys = await pg.evaluate("() => Array.from(document.querySelectorAll('.dsc-row')).map((e) => e.getAttribute('data-key'))")
            bars = await pg.evaluate("() => Array.from(document.querySelectorAll('.dsc-plot')).map((p) => Array.from(p.querySelectorAll('.ds-b')).map((g) => g.getAttribute('data-id')).filter((x, i, a) => a.indexOf(x) === i).length)")
            assert "r1" not in keys and bars[0] > 5 and bars[1] > 5, (keys[:3], bars)
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=120)


def test_phone_width_the_page_does_not_scroll_sideways_and_the_keys_work(browsers):
    async def go():
        async with browsers.page(390, 700, route=router()) as pg:
            await opened(pg)
            assert await pg.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1") is True
            assert await pg.evaluate("() => document.querySelector('.dsc-names').getBoundingClientRect().width") <= 200
            assert len(await pg.evaluate(ROWS)) == 6
            await pg.focus(".dsc-row[tabindex='0']")
            await pg.keyboard.press("]")
            assert await pg.evaluate("() => document.activeElement.getAttribute('data-change')") != "same"
            btns = await pg.evaluate("() => Array.from(document.querySelectorAll('.ds-tb .dt-btn')).every((b) => b.getBoundingClientRect().right <= window.innerWidth + 1)")
            assert btns is True
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=120)
