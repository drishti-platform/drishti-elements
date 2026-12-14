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
# See the LICENSE file in the root of this repository.
"""The grid's export II in the browser (grid parity E15, E16): the Export menu offers the styled workbook (keyboard: the menu opens with the
key and the item runs with Enter); the file that comes down is a real xlsx whose parts are well-formed XML, deflated, with the title row merged
and the heading frozen; a grid with the host's exportServer hands the state to it and downloads what it answered; the same on a phone width
and in both Simple themes (simple, simple-dark)."""
import io
import zipfile
from pathlib import Path
from xml.etree import ElementTree

import pytest

pytestmark = pytest.mark.spread

STATIC = Path(__file__).resolve().parents[1]
ORIGIN = "http://render.test"
PAGE = "/tests/support/drishti_grid-export.html"
HEADERS = {"content-security-policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:"}
TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "application/javascript", ".json": "application/json"}
CSP_JS = ("window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));")
READY = "() => window.__harness && window.__harness.ready && document.querySelector('.dg-row')"
SETTLE = "() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30))))"
NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}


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


async def downloaded(pg, action):
    async with pg.expect_download(timeout=20000) as d:
        await pg.evaluate("(a) => window.__harness.grid.runAction(a)", action)
    path = await (await d.value).path()
    return Path(path).read_bytes()


def check_workbook(data):
    z = zipfile.ZipFile(io.BytesIO(data))
    assert z.testzip() is None
    assert any(i.compress_type == zipfile.ZIP_DEFLATED for i in z.infolist()), "the parts are deflated"
    for n in z.namelist():
        ElementTree.fromstring(z.read(n))
    sheet = ElementTree.fromstring(z.read("xl/worksheets/sheet1.xml"))
    assert sheet.find(".//m:mergeCell", NS).get("ref") == "A1:C1"
    assert sheet.find(".//m:pane", NS).get("ySplit") == "2" and sheet.find(".//m:pane", NS).get("state") == "frozen"
    assert len(sheet.findall(".//m:sheetData/m:row", NS)) == 62


def test_the_styled_workbook_comes_down_in_both_simple_themes(browsers):
    async def go():
        for theme in ("simple", "simple-dark"):
            async with browsers.page(1000, 600, route=router()) as pg:
                await opened(pg, "?theme=" + theme)
                check_workbook(await downloaded(pg, "export-report"))
                assert pg.errors == [], pg.errors
                assert await pg.evaluate("window.__csp") == []
    browsers.run(go(), timeout=180)


def test_the_menu_offers_it_and_the_keyboard_runs_it(browsers):
    async def go():
        async with browsers.page(1000, 600, route=router()) as pg:
            await opened(pg)
            await pg.click("[data-act='menu-export']")
            await pg.evaluate(SETTLE)
            items = await pg.evaluate("() => Array.from(document.querySelectorAll('.dg-menu [role=menuitem]')).map((e) => e.textContent)")
            assert any("styled workbook" in i for i in items), items
            idx = next(i for i, t in enumerate(items) if "styled workbook" in t)
            async with pg.expect_download(timeout=20000) as d:
                for _ in range(idx):
                    await pg.keyboard.press("ArrowDown")
                await pg.keyboard.press("Enter")
            check_workbook(Path(await (await d.value).path()).read_bytes())
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=120)


def test_the_hosts_server_makes_the_file_and_a_phone_gets_it_too(browsers):
    async def go():
        async with browsers.page(390, 700, route=router()) as pg:
            await opened(pg, "?server=1")
            data = await downloaded(pg, "export-report")
            assert data[:2] == b"PK"
            req = await pg.evaluate("() => window.__harness.served[0]")
            assert req["format"] == "xlsx" and req["columns"] == ["DESK", "ID", "MTM"] and req["rowCount"] == 60, req
            assert pg.errors == [], pg.errors
        async with browsers.page(390, 700, route=router()) as pg:
            await opened(pg)
            check_workbook(await downloaded(pg, "export-report"))
            assert await pg.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1")
    browsers.run(go(), timeout=120)


def lazy_router():
    """The router with the page served WITHOUT the two export scripts, so the grid has to load the part itself."""
    inner = router()

    async def route(r):
        path = r.request.url[len(ORIGIN):].split("?")[0]
        if path != PAGE:
            return await inner(r)
        html = (STATIC / PAGE[1:]).read_text(encoding="utf-8")
        for lib in ("grid-xlsx/drishti_grid_xlsx", "grid-export/drishti_grid_export"):
            html = "\n".join(line for line in html.split("\n") if lib not in line)
        return await r.fulfill(status=200, body=html, headers={"content-type": TYPES[".html"], **HEADERS})
    return route


def test_the_plain_excel_export_loads_its_own_lazy_part_under_the_csp(browsers):
    """The plain writer (drishti-grid-xlsx) is a lazy part of its own: it is not on the page until the first plain Excel export, loads from the vendored tree
    under the page's CSP (script-src 'self'), and the file that comes down is a stored zip of one sheet."""
    async def go():
        async with browsers.page(1000, 600, route=lazy_router()) as pg:
            await opened(pg)
            assert await pg.evaluate("() => !document.querySelector(\"script[src*='drishti_grid_xlsx']\")"), "not loaded before use"
            data = await downloaded(pg, "export-xlsx")
            z = zipfile.ZipFile(io.BytesIO(data))
            assert z.testzip() is None and all(i.compress_type == zipfile.ZIP_STORED for i in z.infolist())
            assert len(ElementTree.fromstring(z.read("xl/worksheets/sheet1.xml")).findall(".//m:sheetData/m:row", NS)) >= 2
            assert await pg.evaluate("() => !!document.querySelector(\"script[src*='drishti_grid_xlsx']\")"), "the part came from a script of the vendored tree"
            assert pg.errors == [], pg.errors
            assert await pg.evaluate("window.__csp") == []
    browsers.run(go(), timeout=120)
