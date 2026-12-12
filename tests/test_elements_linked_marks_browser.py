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
"""The marks of a linked page (drishti-linked, Set 3) in a real browser under the strict CSP, on tests/support/drishti_linked-marks.html: a view painted
with a linked painter; a brush from the bars makes the stub server answer with marks. Checked: the pills say their number without a click ("Stale 4 min",
"Partial 200,000 of 1,412,330"), at most two then "+1", each a real button; the inline note on the row-listing table only; the popover takes focus,
shows the server's own words, closes on Esc and returns focus (keyboard and mouse); one polite announcement; no colour alone (glyph and word); at phone
width the pills go on their own line and nothing scrolls sideways; the pill text reads (WCAG AA) in Simple and Simple dark."""
import json
from pathlib import Path

import pytest

pytestmark = pytest.mark.spread

STATIC = Path(__file__).resolve().parents[1]
ORIGIN = "http://render.test"
PAGE = "/tests/support/drishti_linked-marks.html"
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
            await pg.evaluate("() => window.__harness.run()")
            await pg.wait_for_function("() => (document.getElementById('hx-view').shadowRoot || document.getElementById('hx-view')).querySelectorAll('.dl-pill').length >= 3", timeout=15000)
            await body(pg)
            assert pg.errors == [], pg.errors
            assert await pg.evaluate("window.__csp") == []
    browsers.run(go(), timeout=120)


def ev(pg, js):
    return pg.evaluate("() => { const R = " + ROOT + "; return (" + js + "); }")


def test_the_pills_say_their_numbers_and_each_mark_is_a_button_with_a_focus_managed_popover(browsers):
    async def body(pg):
        orders = "R.querySelector('[data-panel=orders]')"
        pills = await ev(pg, "[..." + orders + ".querySelectorAll('.dl-marks > button')].map((b) => [b.tagName, b.textContent.trim(), b.getAttribute('aria-haspopup'), !!b.querySelector('[aria-hidden=true]')])")
        assert [p[0] for p in pills] == ["BUTTON", "BUTTON", "BUTTON"]
        assert pills[0][1].endswith("Stale 4 min") and pills[1][1].endswith("Partial 200,000 of 1,412,330") and pills[2][1] == "+1", pills
        assert all(p[2] == "dialog" and p[3] for p in pills[:2]), "a glyph hidden from a screen reader, the word is the name"
        note = await ev(pg, orders + ".querySelector('.dl-note').textContent")
        assert "List shows the first 200,000 rows. Totals cover every row." in note
        bars = await ev(pg, "[...R.querySelector('[data-panel=by-country]').querySelectorAll('.dl-marks > button')].map((b) => b.textContent.trim())")
        assert len(bars) == 1 and bars[0].endswith("Thinned 7,449 → 1,500")
        assert await ev(pg, "!R.querySelector('[data-panel=by-country] .dl-note').offsetParent"), "a chart has no inline note"
        said = await pg.evaluate("window.__harness.said")
        assert said[:2] == ["Largest orders: stale 4 min", "Largest orders: partial 200,000 of 1,412,330"] and len(said) == 3 and "panel filtered" in said[2], said      # the marks, then (S2) the chip strip says the change once
        await pg.wait_for_function("(w) => [...document.querySelectorAll('[data-drishti-live=polite]')].some((e) => e.textContent === w)", arg=said[-1])      # announce() fills the region 30 ms later: wait on the words
        live = await pg.evaluate("[...document.querySelectorAll('[data-drishti-live=polite]')].map((e) => e.textContent).join('|')")
        assert live == said[-1], live        # the live region carries the last one said
        # keyboard: Tab to the partial pill, Enter opens; the popover has focus and the server's words; Esc closes and focus returns
        await ev(pg, orders + ".querySelectorAll('.dl-marks > button')[1].focus()")
        await pg.keyboard.press("Enter")
        pop = await ev(pg, "(() => { const p = R.querySelector('.dl-pop'); return p && { focused: (R.activeElement || document.activeElement) === p, text: p.textContent, role: p.getAttribute('role') }; })()")
        assert pop and pop["focused"] and pop["role"] == "dialog"
        assert "only the first 200000 of 1412330 rows are shown" in pop["text"] and "a request returns at most 200000 rows" in pop["text"], pop
        await pg.keyboard.press("Escape")
        back = await ev(pg, "{ gone: !R.querySelector('.dl-pop'), onPill: (R.activeElement || document.activeElement).textContent.includes('Partial'), expanded: " + orders + ".querySelectorAll('.dl-marks > button')[1].getAttribute('aria-expanded') }")
        assert back == {"gone": True, "onPill": True, "expanded": "false"}, back
        # the mouse: open, then the Close button, then +1
        await ev(pg, orders + ".querySelectorAll('.dl-marks > button')[0].click()")
        assert await ev(pg, "!!R.querySelector('.dl-pop')")
        await ev(pg, "R.querySelector('.dl-close').click()")
        assert await ev(pg, "!R.querySelector('.dl-pop')")
        await ev(pg, orders + ".querySelectorAll('.dl-marks > button')[2].click()")
        assert "As of" in await ev(pg, "R.querySelector('.dl-pop').textContent"), "+1 opens the mark that did not fit"
    run(browsers, body)


def test_at_phone_width_the_pills_go_under_the_title_and_nothing_scrolls_sideways(browsers):
    async def body(pg):
        r = await ev(pg, "(() => { const p = R.querySelector('[data-panel=orders]'), t = p.querySelector('.dv-panel-title').getBoundingClientRect(), m = p.querySelector('.dl-marks').getBoundingClientRect(); return { below: m.top >= t.bottom - 1, wide: document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1 }; })()")
        assert r == {"below": True, "wide": True}, r
    run(browsers, body, width=390, height=800)


@pytest.mark.parametrize("theme", ["simple", "simple-dark"])
def test_the_pill_words_read_in_simple_and_simple_dark(browsers, theme):
    async def body(pg):
        ratios = await ev(pg, """(() => {
          const cv = document.createElement('canvas'); cv.width = cv.height = 1; const c = cv.getContext('2d', { willReadFrequently: true });
          const px = (css, under) => { c.clearRect(0, 0, 1, 1); if (under) { c.fillStyle = under; c.fillRect(0, 0, 1, 1); } c.fillStyle = css; c.fillRect(0, 0, 1, 1); const d = c.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; };
          const lum = (v) => { const f = v.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
          return [...R.querySelectorAll('.dl-pill, .dl-note-btn')].map((b) => {
            const cs = getComputedStyle(b), ground = getComputedStyle(b.closest('.dv-panel') || document.body).backgroundColor, under = px(ground === 'rgba(0, 0, 0, 0)' ? getComputedStyle(document.body).backgroundColor : ground);
            const bg = px(cs.backgroundColor, 'rgb(' + under.join(',') + ')'), fg = px(cs.color), a = lum(bg), z = lum(fg);
            return [b.textContent.trim().slice(0, 14), Math.round((Math.max(a, z) + 0.05) / (Math.min(a, z) + 0.05) * 100) / 100];
          }); })()""")
        assert ratios and all(r[1] >= 4.5 for r in ratios), ratios
    run(browsers, body, "theme=" + theme)
