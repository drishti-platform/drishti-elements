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
"""The upgrade promise is in the tree (5.0.0): every library says its stability tier, and the policy and security pages say what they must."""
"""drishti-kits in a real browser, against its static fixture harness (elements/drishti-kits/drishti_harness.html): no server, no framework,
the files served from the folder under a strict CSP. The one binding drives real custom elements (a select bound before it joins the page,
then picked by keyboard; updates; release), the Svelte action's function binds a second element; the page passes axe (vendored under
vendor/axe-core, tests only), mirrors right to left and fits a phone. These are the stable tier's tests of drishti-kits (docs/POLICY.md)."""
from pathlib import Path

import pytest

pytestmark = pytest.mark.spread

STATIC = Path(__file__).resolve().parents[1]
ORIGIN = "http://render.test"
PAGE = "/elements/drishti-kits/drishti_harness.html"
HEADERS = {"content-security-policy": "default-src 'self'; script-src 'self'; style-src 'self'"}
TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "application/javascript", ".json": "application/json"}
READY = "() => window.__harness && window.__harness.ready && document.querySelector('#hx-select .di-select-control') && document.getElementById('hx-note').text"
AXE = "/vendor/axe-core/axe.min.js"
AXE_RUN = """async () => (await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } }))
  .violations.map((v) => v.id + ' (' + v.impact + '): ' + v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | '))"""
CTL = "#hx-select .di-select-control"
#: the gaps between an open option's words and its box: [left, right]
EDGES = """() => { const o = document.querySelector('.di-select-pop [role=option]'); const r = document.createRange(); r.selectNodeContents(o);
  const t = r.getBoundingClientRect(), b = o.getBoundingClientRect(); return [t.left - b.left, b.right - t.right]; }"""


async def route(r):
    path = r.request.url[len(ORIGIN):].split("?")[0]
    f = STATIC / path[1:] if path.startswith("/") else None
    if f and f.is_file():
        headers = {"content-type": TYPES.get(f.suffix, "application/octet-stream")}
        if f.suffix == ".html":
            headers.update(HEADERS)
        return await r.fulfill(status=200, body=f.read_bytes(), headers=headers)
    return await r.fulfill(status=404, body="")


def run(browsers, body, query="", width=1280, height=900):
    async def go():
        async with browsers.page(width, height, route=route) as pg:
            await pg.goto(ORIGIN + PAGE + ("?" + query if query else ""))
            await pg.wait_for_function(READY)
            await body(pg)
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=90)


async def h(pg, expr):
    return await pg.evaluate("() => " + expr)


async def axe(pg):
    if not await pg.evaluate("() => !!window.axe"):
        await pg.add_script_tag(url=ORIGIN + AXE)
    return await pg.evaluate(AXE_RUN)


def test_the_one_binding_drives_real_elements_picked_by_keyboard_updated_and_released(browsers):
    async def body(pg):
        assert await h(pg, "document.getElementById('hx-select').value") == "Credit"
        assert await pg.get_attribute(CTL, "aria-label") == "Desk"                         # the label was there when the select joined the page
        assert await h(pg, "document.getElementById('hx-select').classList.contains('hx-bound')")
        await pg.focus(CTL)
        await pg.keyboard.press("ArrowDown")
        await pg.wait_for_selector(".di-select-pop [role=listbox]")
        await pg.keyboard.press("Home")
        await pg.keyboard.press("Enter")
        assert await h(pg, "window.__harness.events.filter((e) => e.name === 'change').map((e) => e.value)") == ["Rates"]
        assert await pg.text_content("#hx-picked") == "Picked Rates"
        await h(pg, "window.__harness.desk.set(Object.assign({}, window.__harness.values, { value: 'Foreign exchange' }))")
        assert await h(pg, "document.getElementById('hx-select').value") == "Foreign exchange"
        await h(pg, "window.__harness.desk.release()")
        await pg.focus(CTL)
        await pg.keyboard.press("ArrowDown")
        await pg.wait_for_selector(".di-select-pop [role=listbox]")
        await pg.keyboard.press("Home")
        await pg.keyboard.press("Enter")
        assert len(await h(pg, "window.__harness.events.filter((e) => e.name === 'change')")) == 1, "a released binding calls no handler"
        note = await h(pg, "[document.getElementById('hx-note').text, window.__harness.events.filter((e) => e.name === 'truncated').length > 0]")
        assert note == ["Kits bind every custom element the same way", True]
        await h(pg, "window.__harness.note.update({ text: 'Short' })")
        assert await h(pg, "document.getElementById('hx-note').text") == "Short"
    run(browsers, body)


@pytest.mark.parametrize("query", ["", "dir=rtl"])
def test_the_bound_page_passes_axe(browsers, query):
    async def body(pg):
        assert await axe(pg) == []
        await pg.focus(CTL)
        await pg.keyboard.press("ArrowDown")
        await pg.wait_for_selector(".di-select-pop [role=listbox]")
        assert await axe(pg) == []                                                       # the open list too
    run(browsers, body, query)


def test_the_bound_page_mirrors_right_to_left(browsers):
    async def body(pg):
        assert await h(pg, "getComputedStyle(document.querySelector('" + CTL + "')).direction") == "rtl"
        await pg.focus(CTL)
        await pg.keyboard.press("ArrowDown")
        await pg.wait_for_selector(".di-select-pop [role=option]")
        left, right = await pg.evaluate(EDGES)
        assert right < left, (left, right)                                              # an option's words start at the right
        assert await h(pg, "document.documentElement.scrollWidth <= window.innerWidth + 1")
    run(browsers, body, "dir=rtl")


def test_the_bound_page_fits_a_phone(browsers):
    async def body(pg):
        fits = "() => Array.from(document.querySelectorAll('main *')).filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1).map((e) => e.className).slice(0, 5)"
        assert await pg.evaluate(fits) == []
        await pg.focus(CTL)
        await pg.keyboard.press("ArrowDown")
        await pg.wait_for_selector(".di-select-pop [role=listbox]")
        assert await h(pg, "document.querySelector('.di-select-pop').getBoundingClientRect().right <= document.documentElement.clientWidth + 1")
    run(browsers, body, width=390, height=844)
