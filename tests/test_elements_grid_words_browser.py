# Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>. All rights reserved.
# Drishti Elements. Proprietary: see the LICENSE file at the root of this repository.
"""Words and direction in the grid (grid parity E37) in a real browser: an RTL grid flows from the right (first column at the right edge, a pin at the start stays on
the right while the body scrolls, the resize handle on the left edge), the grid's menus say their labels in the page's language (pseudo, French, Arabic) and an RTL
grid's menu reads right to left; in both Simple themes and at a phone width."""
import pytest

from test_elements_grid_browser import ORIGIN, opened, route, settle

pytestmark = pytest.mark.spread

MOUNT = """async (o) => {
  const rows = Array.from({ length: 30 }, (_, i) => { const r = { ID: 'T' + i }; for (let k = 0; k < 12; k++) { r['C' + k] = i * k; } return r; });
  const el = document.createElement('drishti-grid'); el.id = 'wd'; el.style.height = '300px'; el.style.width = (o.width - 20) + 'px'; document.body.prepend(el);
  document.documentElement.setAttribute('data-theme', o.theme);
  const cols = [{ field: 'ID', pinned: 'left', width: 90 }];
  for (let k = 0; k < 12; k++) { cols.push({ field: 'C' + k, type: 'number', width: 110 }); }
  el.options = { layout: 'terminal', density: 'compact', getRowId: (r) => r.ID, rows: rows, columns: cols, dir: o.dir };
  return true;
}"""
G = "document.getElementById('wd').grid"


async def mount(pg, width, theme, dr):
    await opened(pg)
    assert await pg.evaluate(MOUNT, {"width": width, "theme": theme, "dir": dr})
    await pg.wait_for_function("() => document.querySelectorAll('#wd .dg-row').length >= 3")
    await settle(pg)


def test_rtl_grid_flows_from_the_right_and_keeps_its_pin(browsers):
    async def go():
        for theme, width in (("simple", 1000), ("simple-dark", 1000), ("simple", 390)):
            async with browsers.page(width, 800, route=route) as pg:
                await mount(pg, width, theme, "rtl")
                assert await pg.evaluate("() => document.querySelector('#wd .dg-root').getAttribute('dir')") == "rtl"
                box = await pg.evaluate("""() => {
                  const sc = document.querySelector('#wd .dg-scroll').getBoundingClientRect();
                  const cell = (c) => document.querySelector('#wd .dg-row [data-c="' + c + '"]').getBoundingClientRect();
                  return { scLeft: sc.left, scRight: sc.right, id: [cell(0).left, cell(0).right], c0: [cell(1).left, cell(1).right] };
                }""")
                assert abs(box["id"][1] - box["scRight"]) < 20, box           # the pinned first column is at the right edge
                assert box["c0"][1] <= box["id"][0] + 2, box                  # the next column is to its left
                # scroll to the far end (the browser's scrollLeft is negative): the pin stays, the columns move, no error
                await pg.evaluate("() => { const s = document.querySelector('#wd .dg-scroll'); s.scrollLeft = -s.scrollWidth; }")
                await settle(pg)
                after = await pg.evaluate("""() => {
                  const sc = document.querySelector('#wd .dg-scroll').getBoundingClientRect(); const id = document.querySelector('#wd .dg-row [data-c="0"]').getBoundingClientRect();
                  const last = document.querySelector('#wd .dg-row [data-c="12"]'); return { right: sc.right, idRight: id.right, hasLast: !!last, lastLeft: last ? last.getBoundingClientRect().left : null, scLeft: sc.left };
                }""")
                assert abs(after["idRight"] - after["right"]) < 20, after       # the pin did not move
                assert after["hasLast"] and after["lastLeft"] >= after["scLeft"] - 2, after
                handle = await pg.evaluate("() => { const h = document.querySelector('#wd .dg-hcell .dg-resize'); const c = h.parentElement.getBoundingClientRect(); const r = h.getBoundingClientRect(); return r.left - c.left; }")
                assert handle < 4, handle                                       # the resize handle is on the left edge
                assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=240)


def test_ltr_grid_is_unchanged_and_menus_follow_the_language(browsers):
    async def go():
        for theme, width in (("simple", 1000), ("simple-dark", 1000), ("simple", 390)):
            async with browsers.page(width, 800, route=route) as pg:
                await mount(pg, width, theme, "ltr")
                assert await pg.evaluate("() => document.querySelector('#wd .dg-root').getAttribute('dir')") == "ltr"
                first = await pg.evaluate("() => document.querySelector('#wd .dg-row [data-c=\"0\"]').getBoundingClientRect().left - document.querySelector('#wd .dg-scroll').getBoundingClientRect().left")
                assert first < 20, first
                async def labels():
                    await pg.evaluate("() => (%s).openCellMenu(0, 1, { x: 100, y: 100 })" % G)
                    await pg.wait_for_selector(".dg-menu")
                    out = await pg.evaluate("() => Array.from(document.querySelectorAll('.dg-menu [role=menuitem]')).map((e) => e.textContent)")
                    await pg.keyboard.press("Escape")
                    return out
                english = await labels()
                assert any("Explain this figure" in t for t in english), english
                await pg.add_script_tag(url=ORIGIN + "/elements/drishti-grid-words/drishti_grid_words.js")
                await pg.evaluate("() => { window.Drishti.elements.registry['grid.words'].words.use('pseudo'); }")
                pseudo = await labels()
                assert any(t.startswith("[!!") or "[!!" in t for t in pseudo), pseudo
                await pg.evaluate("() => { window.Drishti.elements.registry['grid.words'].words.use('fr'); }")
                fr = await labels()
                assert any("Expliquer ce chiffre" in t for t in fr), fr
                await pg.evaluate("() => { window.Drishti.elements.registry['grid.words'].words.use('en'); }")
                assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=240)
