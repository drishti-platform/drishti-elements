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

"""The docs site in a real browser, under the site's own strict Content-Security-Policy: a component page draws its live example in the frame,
the code tabs switch every example of the page and keep the framework in the address, Copy copies, and the search box in the header finds a
property, an event and an example by name. The pages are built into a temporary folder (tools/docs/render_site.py); the release tree's files
(gallery, elements, css, vendor) are served from the repository."""
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools" / "docs"))
import render_site as site  # noqa: E402
from browser_harness import ENGINE  # noqa: E402

ORIGIN = "http://localhost"           # a secure context (the clipboard), every request answered by the route: no server
TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "application/javascript", ".json": "application/json", ".svg": "image/svg+xml"}
CSP_JS = ("window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));")


@pytest.fixture(scope="module")
def built(tmp_path_factory):
    out = tmp_path_factory.mktemp("site")
    made = site.render_docs(out, "0.0.0-test")
    assert made["pages"] and not made["broken"]
    return out


def router(out: Path, fetched: list):
    async def route(r):
        path = r.request.url[len(ORIGIN):].split("?")[0].split("#")[0].lstrip("/")
        f = out / path if (out / path).is_file() else ROOT / path
        if not f.is_file():
            fetched.append(path + " 404")
            return await r.fulfill(status=404, body="")
        headers = {"content-type": TYPES.get(f.suffix, "application/octet-stream")}
        if f.suffix == ".html":
            headers["content-security-policy"] = site.CSP
        return await r.fulfill(status=200, body=f.read_bytes(), headers=headers)
    return route


def test_a_component_page_runs_its_example_switches_tabs_and_searches(browsers, built):
    results = {}

    async def go():
        fetched, errors = [], []
        async with browsers.page(1280, 900, route=router(built, fetched)) as pg:
            if ENGINE == "chromium":                     # reading the clipboard back is a Chromium permission; Firefox has no such grant
                await pg.context.grant_permissions(["clipboard-read", "clipboard-write"], origin=ORIGIN)
            await pg.add_init_script(CSP_JS)
            pg.on("pageerror", lambda e: errors.append(str(e)))
            await pg.goto(ORIGIN + "/docs/components/drishti-grid.html")
            await pg.wait_for_selector("figure.example iframe")
            await pg.locator("figure.example iframe").first.scroll_into_view_if_needed()
            handle = await pg.locator("figure.example iframe").first.element_handle()
            frame = await handle.content_frame()
            await frame.wait_for_function("() => window.__example && window.__example.status !== 'loading'", timeout=30000)
            results["example"] = await frame.evaluate("() => ({ id: window.__example.id, status: window.__example.status, error: String(window.__example.error || '') })")
            figures = await pg.locator("figure.example").count()
            await pg.locator("figure.example").first.locator("[role=tab][data-fw=react]").click()
            results["url"] = pg.url
            results["selected"] = await pg.evaluate("() => [...document.querySelectorAll('figure.example')].map((f) => "
                                                    "f.querySelector('[role=tab][data-fw=react]') ? f.querySelector('[role=tab][aria-selected=true]').dataset.fw : 'react')")   # one form only: nothing to pick
            results["visible"] = await pg.evaluate("() => { const f = document.querySelector('figure.example'); "
                                                   "return [...f.querySelectorAll('[role=tabpanel]')].filter((p) => !p.hidden).map((p) => p.dataset.fw); }")
            await pg.locator("figure.example").first.locator(".example-copy").click()
            results["copied"] = await pg.evaluate("() => navigator.clipboard.readText()") if ENGINE == "chromium" else None
            results["react"] = await pg.locator("figure.example").first.locator("[role=tabpanel][data-fw=react]").inner_text()
            found = {}
            for q in ("density", "drishti:ready", "wells layout"):
                await pg.keyboard.press("Escape")
                await pg.locator("#q").fill("")
                await pg.locator("#q").fill(q)
                await pg.wait_for_function("() => !document.getElementById('find-results').hidden")
                found[q] = await pg.evaluate("() => [...document.querySelectorAll('#find-results .kind')].map((k) => k.textContent)")
            results["found"] = found
            await pg.keyboard.press("Escape")
            await pg.goto(ORIGIN + "/docs/components/drishti-grid.html?fw=vue")
            results["kept"] = await pg.evaluate("() => document.querySelector('figure.example [role=tab][aria-selected=true]').dataset.fw")
            results["csp"] = await pg.evaluate("() => window.__csp")
            results["figures"], results["errors"], results["missing"] = figures, errors, [f for f in fetched if f.endswith(" 404")]

    browsers.run(go(), timeout=180)
    assert results["example"]["status"] == "ready", results["example"]
    assert results["figures"] >= 2 and not results["errors"] and not results["csp"] and not results["missing"], results
    assert "fw=react" in results["url"] and set(results["selected"]) == {"react"} and results["visible"] == ["react"]
    assert results["copied"] is None or (results["copied"].strip() == results["react"].strip() and results["copied"].strip())
    assert "Attributes" in results["found"]["density"] and "Events" in results["found"]["drishti:ready"] and "Examples" in results["found"]["wells layout"]
    assert results["kept"] == "vue"
