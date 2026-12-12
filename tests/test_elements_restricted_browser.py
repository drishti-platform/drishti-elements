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
"""The restricted value and the notice slot, drawn (drishti-core): a restricted cell of a grid is the one chip (dots for the eye, "Restricted:
<words>" as its text alternative, a registered reason's words, an unknown reason the plain mask), the chip and the notice slot are
readable in every theme and add no inline style under the strict CSP of the grid harness page."""
import pytest

from test_elements_grid_browser import opened, route, settle

pytestmark = pytest.mark.spread

MOUNT = """() => {
  const C = window.Drishti.elements.values;
  C.registerMaskReasons({ desk: 'your desk may not see this' });
  const el = document.createElement('drishti-grid');
  el.id = 'mask-grid';
  el.style.height = '240px';
  document.body.prepend(el);
  el.options = { layout: 'wells', density: 'compact', columns: [{ field: 'ID' }, { field: 'AMOUNT', type: 'number' }],
    rows: [{ ID: 'T-1', AMOUNT: { $masked: true, reason: 'desk' } }, { ID: 'T-2', AMOUNT: { $masked: true, reason: 'unregistered' } }, { ID: 'T-3', AMOUNT: 12 }] };
  const slot = C.noticeSlot(document, [{ id: 'p', text: 'Partial data: 2 of 5 answered', tone: 'warn' }]);
  slot.el.id = 'notices-under-test';
  document.body.prepend(slot.el);
  return true;
}"""


def test_a_restricted_grid_cell_is_the_chip_with_its_words_and_the_slot_is_a_status_line(browsers):
    async def go():
        async with browsers.page(1200, 800, route=route) as pg:
            await opened(pg)
            await pg.evaluate(MOUNT)
            await pg.wait_for_function("() => document.querySelectorAll('#mask-grid .drishti-mask').length >= 2")
            await settle(pg)
            chips = pg.locator("#mask-grid .drishti-mask")
            assert await chips.count() == 2
            assert await chips.nth(0).get_attribute("aria-label") == "Restricted: your desk may not see this"
            assert await chips.nth(1).get_attribute("aria-label") == "Restricted"
            assert await chips.nth(0).get_attribute("role") == "img"
            assert "12" in await pg.text_content("#mask-grid")
            slot = pg.locator("#notices-under-test")
            assert await slot.get_attribute("role") == "status"
            assert await slot.get_attribute("aria-live") == "polite"
            assert await slot.locator(".drishti-notice-warn").text_content() == "Partial data: 2 of 5 answered"
            for theme in ("light", "terminal"):
                await pg.evaluate("(t) => document.documentElement.setAttribute('data-theme', t)", theme)
                ink, ground = await pg.evaluate("() => { const s = getComputedStyle(document.querySelector('.drishti-mask-compact')); return [s.color, s.backgroundColor]; }")
                assert ink != ground
            assert pg.errors == [], pg.errors
            assert await pg.evaluate("window.__csp") == []
    browsers.run(go(), timeout=120)
