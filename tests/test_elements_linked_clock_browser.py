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
"""The time strip of a linked page (drishti-linked, Set 2) in a real browser under the strict CSP, on tests/support/drishti_linked-clock.html: the AsOf
control as the strip (Live | Paused | Date, a scrubber read on release, Back to live), a table with no history, the per-panel "as of" tag. Checked: the
words and the one-row strip at desktop width; a step by keyboard (Left, End = live, Home = the earliest day) reads every following panel once and says it
once; the past is amber with an icon and the words "figures are as of then"; the table without history says "Live only" and draws nothing, with Back to live; the
panels that can answer wear the "As of" tag; Paused reads nothing; at phone width the scrubber gives way to the step buttons and nothing scrolls sideways; the
words read (WCAG AA) in Simple and Simple dark, live and past."""

from pathlib import Path

import pytest

pytestmark = pytest.mark.spread

STATIC = Path(__file__).resolve().parents[1]
ORIGIN = "http://render.test"
PAGE = "/tests/support/drishti_linked-clock.html"
HEADERS = {"content-security-policy": "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:"}
TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "application/javascript", ".json": "application/json"}
READY = "() => window.__harness && window.__harness.ready"
CSP_JS = ("window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));")
ROOT = "(() => { const e = document.getElementById('hx-view'); return e.shadowRoot || e; })()"
CONTRAST = """(el) => {
  const px = (c) => { const m = /^rgba?\\(([^)]+)\\)$/.exec(c) || /^color\\(srgb ([^)]+)\\)$/.exec(c); if (!m) { return null; } const v = m[1].split(/[ ,\\/]+/).filter(Boolean).map(Number); const k = c.startsWith('color(') ? 255 : 1; return [v[0] * k, v[1] * k, v[2] * k, v.length > 3 ? v[3] : 1]; };
  const lum = (c) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  let bg = [255, 255, 255, 1], chain = [];
  for (let n = el; n && n.nodeType === 1; n = n.parentElement || (n.getRootNode && n.getRootNode().host)) { chain.push(getComputedStyle(n).backgroundColor); }
  for (let i = chain.length - 1; i >= 0; i--) { const c = px(chain[i]); if (c && c[3] > 0) { bg = [c[0] * c[3] + bg[0] * (1 - c[3]), c[1] * c[3] + bg[1] * (1 - c[3]), c[2] * c[3] + bg[2] * (1 - c[3]), 1]; } }
  const fg = px(getComputedStyle(el).color), a = lum(fg), b = lum(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}"""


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
            await pg.wait_for_function("() => { const r = (document.getElementById('hx-view').shadowRoot || document.getElementById('hx-view')); return r.querySelector('[data-panel=orders]') && r.querySelector('[data-panel=by-country]'); }", timeout=30000)
            await body(pg)
            assert pg.errors == [], pg.errors
            assert await pg.evaluate("window.__csp") == []
    browsers.run(go(), timeout=120)


def ev(pg, js):
    return pg.evaluate("() => { const R = " + ROOT + "; return (" + js + "); }")


async def said(pg, n):
    await pg.wait_for_function("() => window.__harness.said.length >= " + str(n), timeout=10000)
    return await pg.evaluate("window.__harness.said")


def test_the_strip_reads_on_release_and_the_past_is_said_in_words(browsers):
    async def body(pg):
        words = await pg.evaluate("[...document.querySelectorAll('.drishti-asof-opt')].map((b) => b.textContent)")
        assert words == ["Live", "Paused", "Date"], words
        assert await pg.evaluate("document.querySelector('.drishti-asof-tolive').disabled")
        assert await pg.evaluate("getComputedStyle(document.querySelector('.drishti-asof-strip .drishti-asof-back')).display") == "none", "no step buttons beside the scrubber"
        assert await pg.evaluate("document.querySelector('.drishti-asof-strip').getBoundingClientRect().height") < 60, "one row"
        await pg.focus(".drishti-asof-slider")
        await pg.keyboard.press("ArrowLeft")
        await pg.wait_for_function("() => window.__harness.said.length >= 1", timeout=10000)
        h = await pg.evaluate("({events: window.__harness.events, asked: window.__harness.asked, said: window.__harness.said})")
        assert [e["mode"] for e in h["events"]] == ["date"], h
        assert sorted(a["id"] for a in h["asked"]) == ["by-country", "trend"], "every following panel that can answer is asked once"
        assert h["said"] == ["Page as of 26 Nov 2026: 2 panels re-read, 1 live only"], h["said"]
        strip = await pg.evaluate("({mode: document.querySelector('.drishti-asof-strip').dataset.mode, words: document.querySelector('.drishti-asof-words').textContent, icon: document.querySelector('.drishti-asof-icon').textContent})")
        assert strip == {"mode": "date", "words": "Viewing 26 Nov 2026. Figures are as of then; writes are off.", "icon": "◷"}, strip
        tags = await ev(pg, "Object.fromEntries([...R.querySelectorAll('.dv-panel')].map((p) => [p.dataset.panel, [...p.querySelectorAll('.dl-marks .dl-pill')].map((x) => x.textContent.replace(/\\s+/g, ' ').trim())]))")
        assert any("As of" in t for t in tags["by-country"]), tags
        assert any("Live only" in t for t in tags["orders"]), tags
        lo = await ev(pg, "(() => { const p = R.querySelector('[data-panel=orders]'); const l = p.querySelector('.dl-liveonly'); return {hidden: l.hidden, body: p.querySelector('.dv-panel-b').hidden, text: l.textContent.replace(/\\s+/g, ' ').trim()}; })()")
        assert lo["hidden"] is False and lo["body"] is True, lo
        assert "keeps no history, so it cannot show 26 Nov 2026. Nothing is drawn rather than today's rows." in lo["text"] and lo["text"].endswith("Back to live"), lo
        await pg.keyboard.press("Home")
        await pg.wait_for_function("() => window.__harness.said.length >= 2", timeout=10000)
        assert (await pg.evaluate("window.__harness.said"))[1].startswith("Page as of 2 Nov 2026"), "Home is the earliest day"
        await pg.keyboard.press("End")
        await pg.wait_for_function("() => window.__harness.said.length >= 3", timeout=10000)
        assert (await pg.evaluate("window.__harness.said"))[2] == "Page live: 3 panels re-read", "End is live; the table that keeps no history is drawn again"
        assert await pg.evaluate("document.querySelector('.drishti-asof-strip').dataset.mode") == "live"
        assert await ev(pg, "R.querySelector('[data-panel=orders] .dl-liveonly').hidden") and not await ev(pg, "R.querySelector('[data-panel=orders] .dv-panel-b').hidden")
    run(browsers, body)


def test_back_to_live_is_one_click_from_the_strip_and_from_the_placeholder(browsers):
    async def body(pg):
        await pg.click(".drishti-asof-date")
        await pg.wait_for_function("() => document.querySelector('.drishti-asof-strip').dataset.mode === 'date'")
        await pg.click(".drishti-asof-tolive")
        await pg.wait_for_function("() => document.querySelector('.drishti-asof-strip').dataset.mode === 'live'")
        await pg.click(".drishti-asof-date")
        await pg.wait_for_function("() => window.__harness.said.length >= 3", timeout=10000)
        await ev(pg, "R.querySelector('[data-panel=orders] .dl-lo-live').click()")
        await pg.wait_for_function("() => document.querySelector('.drishti-asof-strip').dataset.mode === 'live'")
        await pg.wait_for_function("() => window.__harness.said.length >= 4", timeout=10000)
    run(browsers, body)


def test_paused_reads_nothing_and_a_date_leaves_it(browsers):
    async def body(pg):
        await pg.click(".drishti-asof-paused")
        await pg.wait_for_function("() => document.querySelector('.drishti-asof-strip').dataset.mode === 'paused'")
        assert await pg.evaluate("window.__harness.asked.length") == 0 and await pg.evaluate("window.__harness.clock.paused") is True
        assert await pg.evaluate("document.querySelector('.drishti-asof-words').textContent") == "Paused. New changes are not shown."
        await pg.click(".drishti-asof-date")
        await pg.wait_for_function("() => window.__harness.asked.length === 2", timeout=10000)
        assert await pg.evaluate("window.__harness.clock.paused") is False
    run(browsers, body)


def test_at_phone_width_the_scrubber_gives_way_to_the_step_buttons_and_nothing_scrolls_sideways(browsers):
    async def body(pg):
        assert await pg.evaluate("getComputedStyle(document.querySelector('.drishti-asof-slider')).display") == "none"
        names = await pg.evaluate("['.drishti-asof-back', '.drishti-asof-field', '.drishti-asof-fwd', '.drishti-asof-tolive'].map((s) => { const e = document.querySelector(s); const r = e.getBoundingClientRect(); return [e.getAttribute('aria-label') || e.tagName, r.height >= 40, r.width > 0]; })")
        assert all(h and w for _, h, w in names), names
        await pg.click(".drishti-asof-back")
        await pg.wait_for_function("() => document.querySelector('.drishti-asof-strip').dataset.mode === 'date'", timeout=10000)
        await pg.wait_for_function("() => window.__harness.said.length >= 1", timeout=10000)
        assert await pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"), "no sideways scroll"
        assert await pg.evaluate("document.querySelector('.drishti-asof-words').getBoundingClientRect().right <= window.innerWidth")
    run(browsers, body, width=390, height=800)


@pytest.mark.parametrize("theme", ["simple", "simple-dark"])
def test_the_strip_and_the_live_only_note_read_in_both_themes_live_and_past(browsers, theme):
    async def body(pg):
        sel = [".drishti-asof-words", ".drishti-asof-opt[aria-pressed=true]", ".drishti-asof-tolive:not(:disabled)"]
        live = await pg.evaluate("(() => { const f = " + CONTRAST + "; return [document.querySelector('.drishti-asof-words'), document.querySelector('.drishti-asof-opt[aria-pressed=true]')].map(f); })()")
        assert all(c >= 4.5 for c in live), live
        await pg.click(".drishti-asof-date")
        await pg.wait_for_function("() => window.__harness.said.length >= 1", timeout=10000)
        past = await pg.evaluate("(() => { const f = " + CONTRAST + "; return sel.map((s) => { const e = document.querySelector(s); return e ? f(e) : null; }); })()".replace("sel.map", str(sel) + ".map"))
        assert all(c is not None and c >= 4.5 for c in past), past
        note = await pg.evaluate("(() => { const f = " + CONTRAST + "; const r = document.getElementById('hx-view'); const root = r.shadowRoot || r; return [root.querySelector('.dl-liveonly'), root.querySelector('.dl-liveonly b'), root.querySelector('.dl-lo-live')].map(f); })()")
        assert all(c >= 4.5 for c in note), note
        tag = await pg.evaluate("(() => { const f = " + CONTRAST + "; const r = document.getElementById('hx-view'); const root = r.shadowRoot || r; return f(root.querySelector('[data-panel=by-country] .dl-marks .dl-pill')); })()")
        assert tag >= 4.5, tag
    run(browsers, body, query="theme=" + theme)
