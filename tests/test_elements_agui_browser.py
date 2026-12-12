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

"""The AG-UI turn view (ELM-026), in a real browser under the strict CSP, on tests/support/drishti_agui.html (recorded frames applied to a TurnReducer):

* in three themes (simple, simple-dark, light): text appears as it arrives and is marked Draft, a tool call shows its arguments and result, the state is a table
  of paths; nothing the agent sent becomes markup (a tag in a message is text); a draft is never in a live region, the commit of a step and the end of the run are;
  after the commit the messages say Committed;
* keys: the items are one Tab stop, the arrows, Home and End walk them, Enter on a tool call opens it;
* an error shows its words in an alert; a reconnect shows the committed step first and the live frames go on;
* on a phone width the page never scrolls sideways."""

from pathlib import Path

import pytest

pytestmark = pytest.mark.spread

STATIC = Path(__file__).resolve().parents[1]
ORIGIN = "http://render.test"
PAGE = "/tests/support/drishti_agui.html"
HEADERS = {"content-security-policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:"}
TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "application/javascript", ".json": "application/json"}
CSP_JS = ("window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));")
READY = "() => window.__harness && window.__harness.ready"
STEP = "(n) => window.__harness.step(n)"
ITEMS = "() => Array.from(document.querySelectorAll('.dag-msg, .dag-ts')).map((e) => [e.getAttribute('data-id'), e.getAttribute('data-kind')])"
SETTLE = "() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30))))"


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


def test_text_arrives_as_a_draft_and_is_committed_with_its_step_in_three_themes(browsers):
    async def go():
        for theme in ("simple", "simple-dark", "light"):
            async with browsers.page(1000, 700, route=router()) as pg:
                await opened(pg, "?theme=" + theme)
                await pg.evaluate(STEP, 5)                                        # run, step, message start, two pieces of text
                msg = await pg.evaluate("() => { const m = document.querySelector('.dag-msg'); return [m.querySelector('.dag-text').textContent, m.querySelector('.dag-chip').textContent, m.getAttribute('aria-busy')]; }")
                assert msg[0] == "Let me <b onclick=alert(1)>check</b> the desk." and msg[1] == "Draft" and msg[2] == "true", msg
                assert await pg.evaluate("() => document.querySelectorAll('.dag-text b, .dag-text *').length") == 0       # a tag in a message is text
                assert await pg.evaluate("() => document.querySelector('.dag-status').textContent") == ""             # a draft is never said
                dashed = await pg.evaluate("() => getComputedStyle(document.querySelector('.dag-msg')).borderTopStyle")
                assert dashed == "dashed", dashed
                await pg.evaluate(STEP, 6)                                        # the message ends, the tool call comes, its arguments and result, the state
                tool = await pg.evaluate("() => { const t = document.querySelector('.dag-tool'); return [t.querySelector('.dag-role').textContent, t.querySelector('.dag-args').textContent, t.querySelector('.dag-result').textContent]; }")
                assert tool == ["Tool: get_pnl", '{"desk":"FX"}', "42"], tool
                state = await pg.evaluate("() => Array.from(document.querySelectorAll('.dag-state tbody tr')).map((r) => r.textContent)")
                assert state == ["/pnl42", "/checked/0limits"], state
                await pg.evaluate(STEP, 20)
                assert await pg.evaluate("() => document.querySelector('.dag-run').textContent") == "Finished"
                chips = await pg.evaluate("() => Array.from(document.querySelectorAll('.dag-msg > .dag-mh .dag-chip')).map((e) => e.textContent)")
                assert chips == ["Draft", "Draft"], chips
                await pg.evaluate("() => { window.__harness.reducer.commit('step-1'); window.__harness.view.flush(); }")
                chips = await pg.evaluate("() => Array.from(document.querySelectorAll('.dag-msg > .dag-mh .dag-chip')).map((e) => e.textContent)")
                assert chips == ["Committed", "Committed"], chips
                assert await pg.evaluate("() => document.querySelector('.dag-status').textContent") != ""            # the commit is said
                solid = await pg.evaluate("() => getComputedStyle(document.querySelector('.dag-msg')).borderTopStyle")
                assert solid == "solid", solid
                assert pg.errors == [], pg.errors
                assert await pg.evaluate("window.__csp") == []
    browsers.run(go(), timeout=240)


def test_keys_walk_the_items_and_open_a_tool_call(browsers):
    async def go():
        async with browsers.page(1000, 700, route=router()) as pg:
            await opened(pg)
            await pg.evaluate(STEP, 20)
            items = await pg.evaluate(ITEMS)
            assert [i[1] for i in items] == ["message", "tool", "message"], items
            tabs = await pg.evaluate("() => document.querySelectorAll('.dag-items [tabindex=\"0\"]').length")
            assert tabs == 1, tabs                                                  # one Tab stop
            await pg.focus(".dag-items [tabindex='0']")
            await pg.keyboard.press("ArrowDown")
            assert await pg.evaluate("() => document.activeElement.getAttribute('data-kind')") == "tool"
            assert await pg.evaluate("() => document.querySelector('.dag-tool').open") is False
            await pg.keyboard.press("Enter")
            assert await pg.evaluate("() => document.querySelector('.dag-tool').open") is True
            await pg.keyboard.press("End")
            assert await pg.evaluate("() => document.activeElement.getAttribute('data-id')") == "m2"
            await pg.keyboard.press("Home")
            assert await pg.evaluate("() => document.activeElement.getAttribute('data-id')") == "m1"
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=120)


def test_an_error_is_an_alert_and_a_reconnect_shows_the_committed_step_first(browsers):
    async def go():
        async with browsers.page(1000, 700, route=router()) as pg:
            await opened(pg)
            await pg.evaluate(STEP, 4)
            await pg.evaluate("() => { const r = window.__harness.reducer; r.apply({ type: 'RUN_ERROR', message: 'the model gave up', code: 'model' }); window.__harness.view.flush(); }")
            err = await pg.evaluate("() => { const a = document.querySelector('.dag-error'); return [a.getAttribute('role'), a.hidden, a.textContent, document.querySelector('.dag-msg .dag-mh').textContent]; }")
            assert err[0] == "alert" and err[1] is False and "the model gave up" in err[2] and "Interrupted" in err[3], err
            await pg.evaluate("""() => { const h = window.__harness, r = h.reducer;
              r.resume({ threadId: 't1', runId: 'r1', stepRef: 'step-1', state: { pnl: 1 }, messages: [{ id: 'm1', role: 'assistant', text: 'Committed words.' }] }); h.view.flush(); }""")
            top = await pg.evaluate("() => [document.querySelector('.dag-run').textContent, document.querySelector('.dag-msg .dag-text').textContent, document.querySelector('.dag-msg .dag-chip').textContent, document.querySelectorAll('.dag-msg').length]")
            assert top == ["Resumed from the last committed step", "Committed words.", "Committed", 1], top
            await pg.evaluate("() => { const r = window.__harness.reducer; r.apply({ type: 'TEXT_MESSAGE_CONTENT', messageId: 'm2', delta: 'live words' }); window.__harness.view.flush(); }")
            live = await pg.evaluate("() => Array.from(document.querySelectorAll('.dag-msg')).map((m) => [m.querySelector('.dag-text').textContent, m.querySelector('.dag-chip').textContent].join('|'))")
            assert live == ["Committed words.|Committed", "live words|Draft"], live
            assert await pg.evaluate("() => document.querySelector('.dag-run').textContent") == "Running"
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=120)


def test_phone_width_the_page_does_not_scroll_sideways(browsers):
    async def go():
        async with browsers.page(390, 700, route=router()) as pg:
            await opened(pg)
            await pg.evaluate(STEP, 20)
            assert await pg.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1") is True
            assert len(await pg.evaluate(ITEMS)) == 3
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=120)
