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
"""The spans component (drishti-tree) on its gallery page, in a real browser under the strict CSP: the trace draws a bar per visible row on a
shared axis with a restricted label as the chip; the three modes are one component (the Gantt adds the dependency links, the timeline drops
the tree); a row opens and closes with the arrows; a click on the axis puts the cut line and the status line says what was running; zoom
changes the axis; the table alternative lists every span with "Restricted (<word>)"; a long trace draws only the rows in view; the
component is readable in the light theme and adds no inline style."""
import pytest

from test_elements_gallery_browser import audited, frames, run, shot

pytestmark = pytest.mark.spread

STAGE = ".gx-stage drishti-spans"


def test_spans_draw_one_axis_in_three_modes_with_the_keys_the_cut_the_table_and_the_restricted_chip(browsers):
    async def body(pg):
        await pg.wait_for_selector(STAGE + " .ds-b")
        await frames(pg)
        assert await pg.get_attribute(STAGE + " .ds", "data-mode") == "tree"
        assert await pg.get_attribute(STAGE + " [role=treegrid]", "aria-label") == "A nightly load"
        rows = await pg.eval_on_selector_all(STAGE + " .ds-row", "els => els.map((e) => e.dataset.id)")
        assert rows == ["run", "read", "parse", "index", "write", "audit"]    # open to depth 1, in start order (the longer first on a tie: the open index runs to now)
        assert await pg.locator(STAGE + " .ds-b").count() == 6
        assert await pg.locator(STAGE + " .ds-grow").count() == 1                            # the index step has no end: open
        assert await pg.locator(STAGE + " .ds-link").count() == 0                            # a trace has no dependency links
        # the restricted label and figure are the one chip, with the registered words
        chip = pg.locator(STAGE + " .ds-row[data-id=audit] .drishti-mask").first
        assert await chip.get_attribute("aria-label") == "Restricted: the audit step is restricted to its owners"
        # a non-additive figure is marked, and a parent never shows a sum of it
        heads = await pg.eval_on_selector_all(STAGE + " [role=columnheader]", "els => els.map((e) => e.textContent)")
        assert heads == ["Span", "Rows", "p99 ms ◆"]
        # keys: Right opens, Left closes, Down walks
        await pg.focus(STAGE + " .ds-row[data-id=write]")
        await pg.keyboard.press("ArrowRight")
        await frames(pg)
        assert await pg.get_attribute(STAGE + " .ds-row[data-id=write]", "aria-expanded") == "true"
        assert await pg.locator(STAGE + " .ds-row[data-id=c1]").count() == 1
        await pg.keyboard.press("ArrowDown")
        await frames(pg)
        assert await pg.evaluate("document.activeElement.dataset.id") == "c1"
        await pg.keyboard.press("ArrowLeft")                                                  # a leaf: up to the parent
        await frames(pg)
        assert await pg.evaluate("document.activeElement.dataset.id") == "write"
        await pg.keyboard.press("ArrowLeft")
        await frames(pg)
        assert await pg.locator(STAGE + " .ds-row[data-id=c1]").count() == 0
        # the cut line: a click on the axis background, then what was running
        await pg.focus(STAGE + " .ds-row[data-id=write]")
        await pg.keyboard.press("c")
        await frames(pg)
        assert await pg.locator(STAGE + " .ds-cut").count() == 1
        status = await pg.text_content(STAGE + " .ds-status")
        assert "were running" in status or "was running" in status
        await pg.keyboard.press("x")
        await frames(pg)
        assert await pg.locator(STAGE + " .ds-cut").count() == 0
        # zoom changes the axis
        before = await pg.eval_on_selector_all(STAGE + " .ds-tl", "els => els.map((e) => e.textContent)")
        await pg.click(STAGE + " [data-act=zoom-in]")
        await frames(pg)
        after = await pg.eval_on_selector_all(STAGE + " .ds-tl", "els => els.map((e) => e.textContent)")
        assert before != after
        await pg.click(STAGE + " [data-act=reset]")
        # the table alternative: every span, the restricted one as words
        await pg.click(STAGE + " .ds-alt summary")
        await pg.wait_for_selector(STAGE + " .ds-table tbody tr")
        text = await pg.text_content(STAGE + " .ds-table")
        assert "Restricted (audit)" in text and "Nightly load (synthetic)" in text
        assert await pg.locator(STAGE + " .ds-table tbody tr").count() == 9
        assert (await audited(pg, "spans"))["problems"] == []
        await shot(pg, "drishti-gallery-spans-trace.png")
        # the Gantt: the same rows plus the dependency links; the timeline: no tree
        await pg.click(STAGE + " [data-mode=gantt]")
        await frames(pg)
        assert await pg.locator(STAGE + " .ds-link").count() >= 3
        await shot(pg, "drishti-gallery-spans-gantt.png")
        await pg.click(STAGE + " [data-mode=timeline]")
        await frames(pg)
        levels = await pg.eval_on_selector_all(STAGE + " .ds-row", "els => els.map((e) => e.getAttribute('aria-level'))")
        assert levels and all(v is None for v in levels)
        assert await pg.locator(STAGE + " .ds-link").count() == 0
        # light theme: readable
        await pg.click("[data-action=theme]")
        await frames(pg)
        assert await pg.evaluate("document.documentElement.getAttribute('data-theme')") == "light"
        fill, ground = await pg.evaluate("() => { const b = document.querySelector('.gx-stage .ds-bar'); const g = document.querySelector('.gx-stage .ds-scroll'); return [getComputedStyle(b).fill, getComputedStyle(g).backgroundColor]; }")
        assert fill != ground and fill != "none"
    run(browsers, body, "#c=spans")


def test_a_long_trace_draws_only_the_rows_in_view_and_a_live_transaction_grows_it(browsers):
    async def body(pg):
        await pg.wait_for_selector(STAGE + " .ds-b")
        made = await pg.evaluate("""() => {
          const host = document.createElement('div'); host.id = 'long-spans'; document.body.prepend(host);
          const rows = [{ id: 'root', label: 'root', start: 0, end: 100000 }];
          for (let i = 0; i < 5000; i++) { rows.push({ id: 's' + i, parent: 'root', label: 'span ' + i, start: i * 10, end: i * 10 + 40 }); }
          const S = window.Drishti.elements.tree_spans;
          const sp = new S.Spans(host, { rows, openDepth: -1, height: 300, liveMs: 0, label: 'Long' });
          window.__long = sp;
          return rows.length;
        }""")
        assert made == 5001
        await frames(pg)
        n = await pg.locator("#long-spans .ds-row").count()
        assert 5 < n < 60                                                                   # a window of rows, not five thousand
        await pg.evaluate("window.__long.applyTransaction({ add: [{ id: 'late', parent: 'root', label: 'late span', start: 100010, end: 100500 }] })")
        await frames(pg)
        assert await pg.evaluate("window.__long.model.span('late') !== null")
        assert await pg.evaluate("window.__long.model.extent()[1]") == 100500
        await pg.evaluate("window.__long.scroll.scrollTop = 18000")
        await frames(pg)
        ids = await pg.eval_on_selector_all("#long-spans .ds-row", "els => els.map((e) => e.dataset.id)")
        assert "s749" in ids and "s0" not in ids
    run(browsers, body, "#c=spans")
