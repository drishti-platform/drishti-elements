# Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>. All rights reserved.
# Drishti Elements. Proprietary: see the LICENSE file at the root of this repository.
"""The grid's native flex, wrap and autoHeight, and its restricted column, drawn in a browser: flex columns fill the element and follow
its width, a wrapping column makes its row taller (and a long table stays fast), autoHeight is as tall as the rows, link and chip cells are
anchors and chips, a restricted column draws the chip, says why a sort is refused and adds no inline style under the strict CSP."""
import pytest

from test_elements_grid_browser import opened, route, settle

pytestmark = pytest.mark.spread

LONG = "A long description that has to wrap onto several lines because the column is narrow and the words keep coming and coming. " * 2

MOUNT = """(long) => {
  const C = window.Drishti.elements.values;
  C.registerMaskReasons({ entitlement: 'no entitlement to this desk' });
  const mk = (id, h, opts) => { const el = document.createElement('drishti-grid'); el.id = id; el.style.height = h; el.style.width = '900px'; document.body.prepend(el); el.options = opts; return el; };
  mk('flex-grid', '200px', { layout: 'wells', density: 'compact', columns: [{ field: 'ID', width: 100 }, { field: 'NAME', flex: 1 }, { field: 'NOTE', flex: 2 }],
    rows: [{ ID: 'T-1', NAME: 'a', NOTE: 'b' }] });
  mk('wrap-grid', '320px', { layout: 'wells', density: 'compact', columns: [{ field: 'ID', width: 80 }, { field: 'TEXT', width: 240, wrap: true }, { field: 'ST', width: 90, chips: { LATE: 'bad' } },
    { field: 'REF', width: 90, link: '/trade/{ID}' }],
    rows: Array.from({ length: 6 }, (_, i) => ({ ID: 'T-' + i, TEXT: i % 2 ? long : 'short', ST: 'LATE', REF: 'r' + i })) });
  mk('auto-grid', '600px', { layout: 'wells', density: 'compact', autoHeight: 10, columns: [{ field: 'ID' }, { field: 'V', type: 'number' }],
    rows: Array.from({ length: 4 }, (_, i) => ({ ID: 'T-' + i, V: i })) });
  mk('shut-grid', '240px', { layout: 'wells', density: 'compact', columns: [{ field: 'ID' }, { field: 'AMT', header: 'Amount', type: 'number', restricted: 'entitlement' }],
    rows: [{ ID: 'a', AMT: 1 }, { ID: 'b', AMT: 2 }] });
  return true;
}"""


def test_flex_wrap_autoheight_chips_links_and_a_restricted_column(browsers):
    async def go():
        async with browsers.page(1200, 900, route=route) as pg:
            await opened(pg)
            await pg.evaluate(MOUNT, LONG)
            await pg.wait_for_function("() => document.querySelectorAll('#shut-grid .drishti-mask').length >= 2")
            await settle(pg)
            # flex: the three columns fill the width of the element (100 fixed, the rest 1:2)
            await pg.wait_for_function("() => { const w = Array.from(document.querySelectorAll('#flex-grid .dg-hleaf .dg-hcell')).map((c) => Math.round(c.getBoundingClientRect().width)); return w.length === 3 && Math.abs(w.reduce((a, b) => a + b, 0) - 900) <= 20; }")     # the flex widths are drawn: wait on them, never a pause
            w = await pg.evaluate("() => Array.from(document.querySelectorAll('#flex-grid .dg-hleaf .dg-hcell')).map((c) => Math.round(c.getBoundingClientRect().width))")
            assert w[0] == 100 and abs(w[2] - 2 * w[1]) <= 3 and abs(sum(w) - 900) <= 20, w
            await pg.evaluate("() => { document.getElementById('flex-grid').style.width = '600px'; }")
            await pg.wait_for_function("() => { const w = Array.from(document.querySelectorAll('#flex-grid .dg-hleaf .dg-hcell')).map((c) => Math.round(c.getBoundingClientRect().width)); return w.reduce((a, b) => a + b, 0) < 700; }")     # the columns follow the element's new width
            w2 = await pg.evaluate("() => Array.from(document.querySelectorAll('#flex-grid .dg-hleaf .dg-hcell')).map((c) => Math.round(c.getBoundingClientRect().width))")
            assert sum(w2) < sum(w) - 200, (w, w2)
            # wrap: the long rows are taller than the short ones and no text is clipped
            await pg.wait_for_function("() => { const r = Array.from(document.querySelectorAll('#wrap-grid .dg-row')).map((x) => x.getBoundingClientRect().height); return r.length > 1 && r[1] > r[0]; }")     # the wrapped rows are measured
            rows = await pg.evaluate("() => Array.from(document.querySelectorAll('#wrap-grid .dg-row')).map((r) => Math.round(r.getBoundingClientRect().height))")
            assert rows[1] > rows[0] + 20, rows
            clipped = await pg.evaluate("() => Array.from(document.querySelectorAll('#wrap-grid .dg-wrap .dg-text')).some((t) => t.parentElement.clientHeight + 1 < t.offsetHeight)")
            assert not clipped
            assert await pg.locator("#wrap-grid .dg-chip[data-tone='bad']").count() >= 3
            href = await pg.locator("#wrap-grid a.dg-link").first.get_attribute("href")
            assert href.startswith("/trade/T-")
            # autoHeight: the element is as tall as its four rows, not the 600 px given
            await pg.wait_for_function("() => document.getElementById('auto-grid').getBoundingClientRect().height < 600")     # the element has taken its rows' height
            h = await pg.evaluate("() => Math.round(document.getElementById('auto-grid').getBoundingClientRect().height)")
            assert h < 300, h
            # restricted column: the chip with the host's words, a sort refused in words, the state unchanged
            chip = pg.locator("#shut-grid .drishti-mask").first
            assert await chip.get_attribute("aria-label") == "Restricted: no entitlement to this desk"
            await pg.evaluate("() => document.getElementById('shut-grid').grid.model.toggleSort('AMT', false)")
            SAID = "() => Array.from(document.querySelectorAll('#shut-grid .dg-notes, #shut-grid [aria-live]')).map((e) => e.textContent).join(' ')"
            await pg.wait_for_function("() => { const t = (%s)(); return t.includes('Cannot sort by Amount') && t.includes('no entitlement to this desk'); }" % SAID)     # the notice slot is filled: wait on the words
            assert await pg.evaluate("() => document.getElementById('shut-grid').grid.model.sortModel.length") == 0
            said = await pg.evaluate(SAID)     # 3.5: the card's notice slot is a live region too, and comes first
            assert "Cannot sort by Amount" in said and "no entitlement to this desk" in said, said
            assert pg.errors == [], pg.errors
            assert await pg.evaluate("window.__csp") == []
    browsers.run(go(), timeout=120)
