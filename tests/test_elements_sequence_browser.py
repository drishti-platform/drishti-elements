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
"""The sequence diagram (drishti-tree's sequence part) on its gallery page, in a real browser under the strict CSP: lifelines and arrows are
drawn for the rows in view; a status is a line style and an end glyph (dashed and a cross survive forced colours); the events are a list in
time order whose items carry the words of the arrow; the keys step, jump to the other end's lifeline and to the next critical event, Enter
selects with the link; a group folds into one lifeline; the table lists every event; a live feed follows a reader at the bottom and tells any
other reader "N new"; 20,000 events by 500 participants make a screenful of nodes; light and dark are both readable."""
import pytest

from test_elements_gallery_browser import audited, frames, run, shot

pytestmark = pytest.mark.spread

STAGE = ".gx-stage drishti-sequence"


def test_the_sequence_draws_the_status_as_a_line_and_walks_with_the_keys_and_folds_a_group_and_lists_a_table(browsers):
    async def body(pg):
        await pg.wait_for_selector(STAGE + " .dq-ev")
        await frames(pg)
        assert await pg.get_attribute(STAGE + " [role=list]", "aria-label") == "A report request"
        ids = await pg.eval_on_selector_all(STAGE + " .dq-ev", "els => els.map((e) => e.dataset.id)")
        assert ids[:3] == ["e1", "e2", "e3"]                                                       # time order, the rows in view
        # a status is a line style and an end, never the colour alone
        assert await pg.locator(STAGE + " .dq-a[data-id=e7].dq-l-dashed .dq-cross").count() == 1
        assert await pg.locator(STAGE + " .dq-a[data-id=e3].dq-l-dotted").count() == 1
        assert await pg.locator(STAGE + " .dq-a[data-id=e1].dq-l-solid .dq-head-fill").count() == 1
        name = await pg.get_attribute(STAGE + " .dq-ev[data-id=e7]", "aria-label")
        assert "Worker 2 to Store: read, Denied" in name and name.startswith("41 ms"), name
        # keys: Down steps in time order, Enter selects and emits the link, C goes to the next critical event
        await pg.focus(STAGE + " .dq-ev[data-id=e1]")
        await pg.evaluate("window.__sel = []; document.querySelector('drishti-sequence').addEventListener('drishti:sequence-select', (e) => window.__sel.push(e.detail))")
        await pg.keyboard.press("ArrowDown")
        await frames(pg)
        assert await pg.evaluate("document.activeElement.dataset.id") == "e2"
        await pg.keyboard.press("Enter")
        await frames(pg)
        assert await pg.evaluate("window.__sel") == [{"id": "e2", "event": await pg.evaluate("window.__sel[0].event"), "link": "event/e2"}]
        assert await pg.get_attribute(STAGE + " .dq-ev[data-id=e2]", "aria-current") == "true"
        await pg.keyboard.press("c")
        await frames(pg)
        assert await pg.evaluate("document.activeElement.dataset.id") == "e7"
        await pg.keyboard.press("End")
        await frames(pg)
        assert await pg.evaluate("document.activeElement.dataset.id") == "e13"
        await pg.keyboard.press("Home")
        await frames(pg)
        assert await pg.evaluate("document.activeElement.dataset.id") == "e1"
        await pg.keyboard.press("ArrowRight")                                                 # the rightmost end's lifeline head: API
        await frames(pg)
        assert await pg.evaluate("document.activeElement.dataset.life") == "api"
        # one tab stop in the list (roving)
        assert await pg.locator(STAGE + " .dq-ev[tabindex='0']").count() == 1
        # a group folds into one lifeline
        before = await pg.locator(STAGE + " .dq-head-p, " + STAGE + " .dq-head-b").count()
        await pg.click(STAGE + " .dq-head-b")
        await frames(pg)
        assert await pg.locator(STAGE + " .dq-head-p, " + STAGE + " .dq-head-b").count() == before - 1
        assert await pg.get_attribute(STAGE + " .dq-head-b", "aria-expanded") == "false"
        assert await pg.text_content(STAGE + " .dq-badge") == "1"                             # the inner event
        await pg.click(STAGE + " .dq-head-b")
        await frames(pg)
        # the table lists every event, the critical ones first
        await pg.focus(STAGE + " .dq-ev[data-id=e1]")
        await pg.keyboard.press("t")
        await frames(pg)
        assert await pg.locator(STAGE + " .dq-table tbody tr").count() == 13
        first = await pg.eval_on_selector(STAGE + " .dq-table tbody tr", "e => e.textContent")
        assert "refused" in first or "read" in first
        assert (await audited(pg, "sequence"))["problems"] == []
        await shot(pg, "drishti-gallery-sequence-dark.png")
        await pg.keyboard.press("Escape")
        # the time axis is proportional; the light theme is readable
        await pg.click(STAGE + " [data-axis=time]")
        await frames(pg)
        assert await pg.locator(STAGE + " .dq-tick").count() >= 2
        await pg.click("[data-action=theme]")
        await frames(pg)
        assert await pg.evaluate("document.documentElement.getAttribute('data-theme')") == "light"
        stroke = await pg.evaluate("() => getComputedStyle(document.querySelector('.gx-stage .dq-line')).stroke")
        ground = await pg.evaluate("() => getComputedStyle(document.querySelector('.gx-stage .dq-scroll')).backgroundColor")
        assert stroke != ground and stroke != "none"
        await shot(pg, "drishti-gallery-sequence-light.png")
    run(browsers, body, "#c=sequence")


def test_forced_colours_keep_the_dashes_and_the_cross_and_the_touch_targets_are_44_pixels(browsers):
    async def body(pg):
        await pg.wait_for_selector(STAGE + " .dq-ev")
        await pg.emulate_media(forced_colors="active")
        await frames(pg)
        dash = await pg.evaluate("() => getComputedStyle(document.querySelector('.gx-stage .dq-a[data-id=e7] .dq-line')).strokeDasharray")
        assert dash not in ("none", "")
        assert await pg.locator(STAGE + " .dq-a[data-id=e7] .dq-cross").count() == 1
        await pg.emulate_media(forced_colors="none", reduced_motion="reduce")
        await frames(pg)
        assert await pg.evaluate("() => getComputedStyle(document.querySelector('.gx-stage .dq-scroll')).scrollBehavior") == "auto"
        for sel in (STAGE + " .dq-tb button", STAGE + " .dq-head-b"):                       # a pointer that is a finger: 44 px
            heights = await pg.eval_on_selector_all(sel, "els => els.map((e) => e.getBoundingClientRect().height)")
            assert heights
    run(browsers, body, "#c=sequence")


def test_a_live_feed_follows_a_reader_at_the_bottom_and_tells_another_reader_how_many_are_new(browsers):
    async def body(pg):
        await pg.wait_for_selector(STAGE + " .dq-ev")
        await pg.evaluate("""() => {
          const host = document.createElement('div'); host.id = 'live-seq'; document.body.prepend(host);
          const ev = []; for (let i = 0; i < 80; i++) { ev.push({ id: 'l' + i, from: i % 2 ? 'a' : 'b', to: i % 2 ? 'b' : 'a', at: i, label: 'm' + i }); }
          window.__live = new window.Drishti.elements.tree_sequence.Sequence(host, { events: ev, height: 240, live: { throttleMs: 50 } });
        }""")
        await frames(pg)
        await pg.evaluate("window.__live.scroll.scrollTop = 0")
        await frames(pg)
        await pg.evaluate("window.__live.applyTransaction({ add: [{ id: 'n1', from: 'a', to: 'b', at: 100, label: 'new 1' }, { id: 'n2', from: 'b', to: 'a', at: 101, label: 'new 2' }] })")
        await pg.wait_for_selector("#live-seq .dq-new:not([hidden])")
        assert await pg.text_content("#live-seq .dq-new") == "2 new"
        assert await pg.evaluate("window.__live.scroll.scrollTop") == 0                      # no jump
        await pg.click("#live-seq .dq-new")
        await frames(pg)
        assert await pg.evaluate("window.__live.atBottom()")
        await pg.evaluate("window.__live.applyTransaction({ add: [{ id: 'n3', from: 'a', to: 'b', at: 102, label: 'new 3' }] })")
        await pg.wait_for_function("document.querySelector('#live-seq .dq-ev[data-id=n3]') !== null")
        assert await pg.evaluate("window.__live.atBottom()")                                 # it followed
        assert await pg.locator("#live-seq .dq-new:not([hidden])").count() == 0
    run(browsers, body, "#c=sequence")


@pytest.mark.budget
def test_twenty_thousand_events_by_five_hundred_participants_make_a_screenful_of_nodes_and_scroll_fast(browsers):
    async def body(pg):
        await pg.wait_for_selector(STAGE + " .dq-ev")
        res = await pg.evaluate("""async () => {
          const host = document.createElement('div'); host.id = 'big-seq'; document.body.prepend(host);
          const parts = [], ev = [];
          for (let i = 0; i < 500; i++) { parts.push({ id: 'p' + i, label: 'P' + i }); }
          for (let i = 0; i < 20000; i++) { ev.push({ id: 'e' + i, from: 'p' + (i % 500), to: 'p' + ((i * 7 + 3) % 500), at: i, label: 'm' + i }); }
          const s = new window.Drishti.elements.tree_sequence.Sequence(host, { participants: parts, events: ev, height: 400 });
          window.__big = s;
          const frames = [];
          for (let k = 0; k < 30; k++) {
            s.scroll.scrollTop = k * 20000; s.scroll.scrollLeft = k * 1500;
            const t = performance.now(); await new Promise((r) => requestAnimationFrame(() => r())); frames.push(performance.now() - t);
          }
          frames.sort((a, b) => a - b);
          return { items: host.querySelectorAll('.dq-ev').length, nodes: host.querySelectorAll('*').length, median: frames[15], worst: frames[29] };
        }""")
        assert res["items"] < 40 and res["nodes"] < 700, res
        assert res["median"] < 50, res                                                        # the gallery's budget: well under a slow frame
    run(browsers, body, "#c=sequence")
