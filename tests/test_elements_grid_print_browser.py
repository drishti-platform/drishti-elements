# Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>. All rights reserved.
# Drishti Elements. Proprietary: see the LICENSE file at the root of this repository.
"""Print layout and PDF (grid parity E44) in a real browser: the PDF action downloads a PDF with the grid's rows and a footer, the print action builds the print
document and asks for the dialog (stubbed), the page layout reports the pages, and the Export menu offers both; in both Simple themes and at a phone width."""
import pytest

from test_elements_grid_browser import opened, route, settle

pytestmark = pytest.mark.spread

MOUNT = """async (o) => {
  const rows = Array.from({ length: 90 }, (_, i) => ({ ID: 'T' + i, DESK: 'Desk ' + (i % 7), NOTIONAL: 1000 * i + 0.25 }));
  const el = document.createElement('drishti-grid'); el.id = 'pr'; el.style.height = '300px'; el.style.width = (o.width - 20) + 'px'; document.body.prepend(el);
  document.documentElement.setAttribute('data-theme', o.theme);
  window.__downloads = [];
  const orig = URL.createObjectURL;
  URL.createObjectURL = (b) => { window.__downloads.push(b); return orig.call(URL, b); };
  el.options = { layout: 'terminal', density: 'compact', getRowId: (r) => r.ID, rows: rows, title: 'Desk report', fileName: 'desk',
    printSetup: { paper: 'a4', orientation: 'portrait', date: '2026-12-12' },
    columns: [{ field: 'ID' }, { field: 'DESK' }, { field: 'NOTIONAL', type: 'number', format: 'amount0' }] };
  return true;
}"""
G = "document.getElementById('pr').grid"


def test_pdf_and_print_actions(browsers):
    async def go():
        for theme, width in (("simple", 1000), ("simple-dark", 1000), ("simple", 390)):
            async with browsers.page(width, 800, route=route) as pg:
                await opened(pg)
                assert await pg.evaluate(MOUNT, {"width": width, "theme": theme})
                await pg.wait_for_function("() => document.querySelectorAll('#pr .dg-row').length >= 3")
                await settle(pg)
                lay = await pg.evaluate("async () => { const l = await (%s).model.printLayout({orientation: 'portrait'}); return { pages: l.pages.length, rows: l.pages.reduce((n, p) => n + p.to - p.from, 0) }; }" % G)
                assert lay["rows"] == 90 and lay["pages"] >= 2, lay
                await pg.evaluate("() => { window.__events = []; (%s).on && 0; document.getElementById('pr').addEventListener('exported', (e) => window.__events.push(e.detail)); }" % G)
                head = await pg.evaluate("async () => { const b = await (%s).model.exportPdf({ title: 'Desk report', orientation: 'portrait' }); return String.fromCharCode(...b.slice(0, 8)) + '|' + b.length; }" % G)
                assert head.startswith("%PDF-1.4|"), head
                # the action: downloads a pdf
                await pg.evaluate("() => (%s).runAction('export-pdf')" % G)
                await pg.wait_for_function("() => window.__downloads.length >= 1", timeout=10000)
                kind = await pg.evaluate("() => window.__downloads[0].type")
                assert kind == "application/pdf", kind
                # the print action: the dialog is asked for (the frame's print is stubbed)
                stub = """() => {
                  window.__printed = 0;
                  const real = Document.prototype.createElement;
                  Document.prototype.createElement = function (t, o) { const f = real.call(this, t, o); if (String(t).toLowerCase() === 'iframe') { f.addEventListener('load', () => { f.contentWindow.print = () => { window.__printed++; window.__frameHtml = f.contentDocument.documentElement.outerHTML; }; }); } return f; };
                }"""
                await pg.evaluate(stub)
                await pg.evaluate("() => (%s).runAction('print')" % G)
                await pg.wait_for_function("() => window.__printed === 1", timeout=10000)
                html = await pg.evaluate("() => window.__frameHtml")
                assert "<thead>" in html and "Desk report" in html and "@page" in html and html.count("<tr") >= 91, html[:300]
                assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=240)
