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
"""Threads (a lazy part of drishti-views) on its gallery page, in a real browser under the strict CSP: threads group messages with a feed per
thread and the position of each message; an untrusted body is words (no anchor, image, script or handler); a restricted author or body is
the one chip; the count is the host's when given, else the messages held and the word "loaded"; a streamed message says "Draft", is busy and
never inside a live region, and a commit or an abort leaves a normal message or nothing; 100,000 messages are a window of nodes; the keys
J, K, Enter, [ and ] read and select; the table lists every message; the scroll of a very long conversation stays fast (budget)."""
import pytest

from test_elements_gallery_browser import frames, run

pytestmark = pytest.mark.spread

STAGE = ".gx-stage"

MAKE = """(opts) => { const host = document.createElement('div'); host.id = 'th-test'; document.body.prepend(host);
  return window.Drishti.elements.kernel.load('drishti-views-threads').then((P) => { window.__th = new P.Threads(host, opts); window.__P = P; return true; }); }"""

#: the messages of the grouping test: two threads, a hostile body, a restricted author and body, a long one, three states
MESSAGES = [
    {"id": "m1", "thread": "Pricing review", "author": "Ana Ortiz", "role": "analyst", "at": "2026-12-01T09:02:00Z", "body": "The **curve** moved 4 bp overnight. See [the note](https://intranet.example/note) and ![chart](https://tracker.example/pixel.png).", "state": "open", "labels": ["curve"]},
    {"id": "m2", "thread": "Pricing review", "author": "Ben Hale", "role": "reviewer", "at": "2026-12-01T09:10:00Z", "body": "Agreed. Please attach the source.\n\n- snapshot time\n- the curve id", "state": "open"},
    {"id": "m3", "thread": "Pricing review", "author": {"$masked": True, "reason": "desk"}, "role": "desk", "at": "2026-12-01T09:14:00Z", "body": {"$masked": True, "reason": "desk"}, "state": "hold"},
    {"id": "m4", "thread": "Limit breach", "author": "Chi Wu", "role": "risk", "at": "2026-12-01T08:30:00Z", "body": "<img src=x onerror=alert(1)> <script>steal()</script> [open it](javascript:alert(1))", "state": "done", "labels": ["urgent", "desk 4"]},
    {"id": "m5", "thread": "Limit breach", "author": "Dee Park", "role": "desk", "at": "2026-12-01T08:41:00Z", "body": "A long comment that keeps going. " * 11, "state": "open"}]
STATES = {"open": {"label": "Open", "tone": "accent", "glyph": "●"}, "hold": {"label": "On hold", "tone": "warn", "glyph": "⏸"}, "done": {"label": "Done", "tone": "ok", "glyph": "✓"}}


def test_threads_group_by_thread_with_inert_bodies_restricted_chips_and_the_hosts_counts(browsers):
    async def body(pg):
        await pg.wait_for_selector(STAGE + " .dv-th-msg")                     # the gallery's own demo draws its threads
        assert await pg.locator(STAGE + " .dv-th-msg").count() == 3
        await pg.evaluate("window.Drishti.elements.values.registerMaskReasons({ desk: 'this desk is restricted to its members' })")
        await pg.evaluate(MAKE, {"messages": MESSAGES, "states": STATES, "label": "Pricing discussion", "height": 360, "density": "compact"})
        await pg.wait_for_selector("#th-test .dv-th-msg")
        feeds = await pg.eval_on_selector_all("#th-test [role=feed]", "els => els.map((e) => e.getAttribute('aria-label'))")
        assert feeds == ["Limit breach", "Pricing review"] or sorted(feeds) == ["Limit breach", "Pricing review"]
        first = pg.locator("#th-test .dv-th-msg").first
        assert await first.get_attribute("role") == "article" and await first.get_attribute("aria-posinset") == "1"
        # the hostile body is words: nothing in the threads can act
        assert await pg.locator("#th-test .dv-th a, #th-test .dv-th img, #th-test .dv-th script, #th-test .dv-th [onerror]").count() == 0
        text = await pg.text_content("#th-test .dv-th")
        assert "[image: chart] (https://tracker.example/pixel.png)" in text and "javascript:alert(1)" in text and "<script>steal()</script>" in text
        # the restricted author and body are the one chip, with the reason's words
        chips = pg.locator("#th-test .dv-th-msg .drishti-mask")
        assert await chips.count() == 2
        assert await chips.first.get_attribute("aria-label") == "Restricted: this desk is restricted to its members"
        # no count from the host: the messages held, said to be loaded
        counts = await pg.eval_on_selector_all("#th-test .dv-th-count", "els => els.map((e) => e.textContent)")
        assert sorted(counts) == ["2 loaded", "3 loaded"]
        # a state is its word and glyph
        states = await pg.eval_on_selector_all("#th-test .dv-th-state", "els => els.map((e) => e.textContent)")
        assert "● Open" in states and "⏸ On hold" in states and "✓ Done" in states
        await pg.evaluate("() => { window.__th.destroy(); document.getElementById('th-test').remove(); }")
        # the host's counts
        await pg.evaluate(MAKE, {"messages": [{"id": "a", "thread": "T", "author": "x", "at": 1, "body": "hi"}], "counts": {"T": 250}})
        await frames(pg)
        assert await pg.text_content("#th-test .dv-th-count") == "250"
        # a long body is capped with "Show all"
        long_msg = [{"id": "L", "thread": "T", "author": "x", "at": 1, "body": "word " * 1000}]
        await pg.evaluate("(m) => window.__th.destroy() || window.__th.constructor && (window.__th = new window.__P.Threads(document.getElementById('th-test'), { messages: m, bodyMax: 200 })) && 0", long_msg)
        await frames(pg)
        assert "more characters not shown" in await pg.text_content("#th-test .dv-th-body")
        await pg.click("#th-test [data-more=L]")
        await frames(pg)
        assert await pg.locator("#th-test [data-more=L]").count() == 0
    run(browsers, body, "#c=threads")


def test_a_streamed_message_is_a_draft_never_live_and_commit_or_abort_leaves_a_message_or_nothing(browsers):
    async def body(pg):
        await pg.evaluate(MAKE, {"messages": [{"id": "a", "thread": "T", "author": "Ana", "at": 1, "body": "question"}]})
        await pg.evaluate("window.__s = window.__th.stream('s1', { author: 'Assistant', thread: 'T' }); window.__s.append('Hel'); window.__s.append('lo <b>x</b>'); 0")
        await frames(pg, 3)
        art = pg.locator("#th-test [data-key=s1]")
        assert "dv-thread-provisional" in await art.get_attribute("class")
        assert await art.get_attribute("aria-busy") == "true"
        assert "Draft" in await art.text_content()
        assert "Hello <b>x</b>" in await art.locator(".dv-th-body").text_content()          # words, never markup, while provisional
        assert await art.locator("b").count() == 0
        # never in a live region
        assert await pg.evaluate("() => !document.querySelector('#th-test [data-key=s1]').closest('[aria-live]') && !document.querySelector('#th-test [aria-live]')")
        assert await pg.get_attribute("#th-test [role=feed]", "aria-busy") == "true"
        await pg.evaluate("window.__s.commit({ ref: 'm-9' })")
        await frames(pg, 3)
        done = pg.locator("#th-test [data-key=m-9]")
        assert await done.count() == 1 and "dv-thread-provisional" not in await done.get_attribute("class") and await done.get_attribute("aria-busy") is None
        assert "Draft" not in await done.text_content()
        # an abort leaves no node and says so
        await pg.evaluate("window.__a = window.__th.stream('s2', { author: 'Assistant', thread: 'T' }); window.__a.append('half'); window.__a.abort('stopped'); 0")
        await frames(pg, 3)
        assert await pg.locator("#th-test [data-key=s2]").count() == 0
    run(browsers, body, "#c=threads")


def test_a_hundred_thousand_messages_are_a_window_and_the_keys_read_and_select(browsers):
    async def body(pg):
        await pg.evaluate("""() => { const many = []; for (let i = 0; i < 100000; i++) { many.push({ id: 'm' + i, thread: 'T' + (i % 2), author: 'u' + (i % 7), at: i, body: 'message ' + i }); } window.__many = many; }""")
        await pg.evaluate(MAKE, {"messages": [], "height": 400})
        await pg.evaluate("window.__th.destroy(); window.__th = new window.__P.Threads(document.getElementById('th-test'), { messages: window.__many, height: 400, label: 'Many' }); 0")
        await frames(pg, 3)
        assert await pg.locator("#th-test .dv-th-msg").count() < 200
        await pg.evaluate("document.querySelector('#th-test .dv-th-scroll').scrollTop = 2000000")
        await frames(pg, 3)
        ids = await pg.eval_on_selector_all("#th-test .dv-th-msg", "els => els.map((e) => e.dataset.key)")
        assert ids and "m0" not in ids and await pg.locator("#th-test .dv-th-msg").count() < 200
    run(browsers, body, "#c=threads")


def test_the_keys_move_between_messages_select_and_move_between_threads_and_the_table_lists_every_message(browsers):
    async def body(pg):
        await pg.evaluate(MAKE, {"messages": [{"id": "a", "thread": "T1", "author": "Ana", "at": 1, "body": "one", "link": "L-a"}, {"id": "b", "thread": "T1", "author": "Ben", "at": 2, "body": "two"},
                                              {"id": "c", "thread": "T2", "author": "Cy", "at": 3, "body": "three"}]})
        await pg.evaluate("window.__sel = []; window.__th.on('select', (e) => window.__sel.push([e.id, e.link])); 0")
        await pg.focus("#th-test [data-key=a]")
        await pg.keyboard.press("j")
        await frames(pg)
        assert await pg.evaluate("document.activeElement.dataset.key") == "b"
        await pg.keyboard.press("ArrowUp")
        await frames(pg)
        assert await pg.evaluate("document.activeElement.dataset.key") == "a"
        await pg.keyboard.press("Enter")
        assert await pg.evaluate("window.__sel") == [["a", "L-a"]]
        await pg.keyboard.press("]")
        await frames(pg)
        assert await pg.evaluate("document.activeElement.closest('.dv-th-head') !== null")
        await pg.keyboard.press("[")
        await frames(pg)
        assert await pg.evaluate("document.activeElement.closest('.dv-th-head') !== null && document.activeElement.dataset.thread") == "T1"
        # a thread closes and opens
        await pg.click("#th-test [data-thread=T1]")
        await frames(pg)
        assert await pg.locator("#th-test [data-key=a]").count() == 0
        assert await pg.get_attribute("#th-test [data-thread=T1]", "aria-expanded") == "false"
        await pg.click("#th-test .dv-th-alt summary")
        await frames(pg)
        assert await pg.locator("#th-test .dv-th-table tbody tr").count() == 3
    run(browsers, body, "#c=threads")


@pytest.mark.budget
def test_scrolling_a_very_long_conversation_stays_fast(browsers):
    async def body(pg):
        await pg.evaluate("""() => { const many = []; for (let i = 0; i < 100000; i++) { many.push({ id: 'm' + i, thread: 'T', author: 'u', at: i, body: 'message ' + i }); } window.__many = many; }""")
        await pg.evaluate(MAKE, {"messages": [], "height": 400})
        await pg.evaluate("window.__th.destroy(); window.__th = new window.__P.Threads(document.getElementById('th-test'), { messages: window.__many, height: 400 }); 0")
        ms = await pg.evaluate("""async () => { const s = document.querySelector('#th-test .dv-th-scroll'), t0 = performance.now();
          for (let i = 0; i < 100; i++) { s.scrollTop = i * 40000; await new Promise((r) => requestAnimationFrame(r)); } return (performance.now() - t0) / 100; }""")
        assert ms < 60, ms                                      # a frame or two per scroll step, never a rebuild of the list
    run(browsers, body, "#c=threads")
