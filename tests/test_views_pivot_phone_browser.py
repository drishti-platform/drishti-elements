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
"""A pivot with row groups (the pack Sutra examples/pivot-row-groups, captured from the console's preview) draws its cells at a phone's
width and at a desktop's. The makers part draws a pivot after the painter's own first paint: until then the panel body says aria-busy (what
a reader that waits for the view to settle waits on) and it emits "drawn" when the cells are there; Drishti's render parity test read the
view in that gap and found none of them (docs/plans/RENDERER_PARITY_GAPS.md)."""
import json
from pathlib import Path

import pytest
from test_views_browser import ev, run

pytestmark = pytest.mark.spread

VIEW = json.loads((Path(__file__).parent / "support" / "pivot_row_groups_view.json").read_text(encoding="utf-8"))
BUSY = "R.querySelectorAll('.dv-panel-b[aria-busy=true]').length"


@pytest.mark.parametrize("width", [390, 1280])
def test_a_pivot_is_busy_until_the_makers_part_has_drawn_its_cells(browsers, width):
    async def body(pg):
        bad = await pg.evaluate("""(v) => new Promise((done) => { const H = window.__harness, got = (window.__drawn = []), bad = [];
          H.paint(v); H.handle.on('drawn', (e) => got.push(e.detail.panel));
          const R = document.getElementById('hx-view').shadowRoot;
          const look = () => {                                      // every frame: a pivot panel with no table yet says it is busy
            R.querySelectorAll('.dv-panel[data-panel]').forEach((p) => { const b = p.querySelector('.dv-panel-b');
              if (b && !b.querySelector('table') && b.getAttribute('aria-busy') !== 'true' && !p.querySelector('.dv-denied-why')) { bad.push(p.dataset.panel); } });
            if (got.length >= 3) { done(bad); } else { requestAnimationFrame(look); } };
          look(); })""", VIEW)
        assert bad == [], "a pivot with no cells yet is not marked busy: %s" % bad
        assert await ev(pg, BUSY) == 0
        for _ in range(10):                                        # the groups' leaf rows are a twisty away
            await pg.evaluate("() => [...document.getElementById('hx-view').shadowRoot.querySelectorAll('.dv-twisty[aria-expanded=false]')].forEach((b) => b.click())")
        texts = await ev(pg, "[...R.querySelectorAll('.dv-pivot td')].map((c) => c.textContent)")
        assert "274.9k" in texts and "\u221241.3k" in texts and len(texts) >= 17 * 2
    run(browsers, body, "view=V001", width=width)
