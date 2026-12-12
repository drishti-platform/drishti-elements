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
#
"""The live grid's chip and the server's staleSince mark: the chip says "STALE since <time>" in the warn tone when the stream sends a stale event with a
time, and says nothing more when it sends null. The grid never decides a source is stale by its own clock."""
import pytest

from test_elements_grid_browser import opened, route

pytestmark = pytest.mark.spread

MOUNT = """async () => {
  const { LiveSetGrid } = await import('/elements/drishti-grid-live/src/drishti_index.js');
  const spec = { id: 't', title: 'Trades', kind: 'trade', key: 'ID', version: 'V', columns: [{ field: 'ID', type: 'id' }, { field: 'V', type: 'number' }, { field: 'AMT', type: 'number' }] };
  const rows = [{ id: 'a', version: 1, seq: 1, doc: { ID: 'a', V: 1, AMT: 5 } }];
  const api = { rows: () => Promise.resolve({ rows: rows, total: 1, seq: 1, live: true }), schema: () => Promise.resolve({}) };
  let h = null;
  const host = document.createElement('div'); host.style.height = '300px'; host.id = 'live-under-test'; document.body.appendChild(host);
  const set = new LiveSetGrid(host, { spec: spec, api: api, channel: { subscribe: (hs) => { h = hs; window.__live = hs; return () => undefined; } } });
  await set.start();
  return true;
}"""


def test_the_chip_shows_the_servers_stale_mark_in_the_warn_tone(browsers):
    async def go():
        async with browsers.page(1200, 800, route=route) as pg:
            await opened(pg)
            await pg.evaluate(MOUNT)
            chip = "#live-under-test .dg-live-chip"
            await pg.wait_for_selector(chip)
            assert await pg.get_attribute(chip, "data-tone") is None and "STALE" not in await pg.text_content(chip)
            await pg.evaluate("() => window.__live.stale({ staleSince: 1765500000000 })")
            assert "STALE since 2025-12-12" in await pg.text_content(chip)
            assert await pg.get_attribute(chip, "data-tone") == "warn" and await pg.get_attribute(chip, "data-stale-since") == "1765500000000"
            await pg.evaluate("() => window.__live.stale({ staleSince: null })")
            assert "STALE" not in await pg.text_content(chip) and await pg.get_attribute(chip, "data-tone") is None
    browsers.run(go())
