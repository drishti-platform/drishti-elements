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
"""The inert renderer, the panel notices and the historical state of drishti-views, and the guarded action of drishti-inputs, in a real
browser under the strict CSP of the harness pages (nothing inline, nothing from outside):

* <drishti-inert> given hostile words (a tag with an event handler, a script, a javascript address, an image with a tracker address, a
  bidi control) makes no anchor, image, script or handler, shows the address as text and the hidden characters as tokens, and runs nothing;
* a panel's notices are one status line under its header; a view that follows an as-of bus is marked historical, its buttons are
  disabled, a trigger that would write is refused (the blocked event) and going live lifts it all;
* a guarded action: the preview and what each change blocks, the reason asked, the typed word, the answer with the hash given, an expired
  preview refused, Escape walks away."""
import pytest

import test_elements_inputs_browser as inputs_page
import test_views_browser as views_page
from test_views_browser import ORIGIN, PAGE, READY, frame, router

pytestmark = pytest.mark.spread

VM = """{ contract: '1.0', ref: { kind: 'book', id: 'RATES' }, title: { pill: 'Book', id: 'RATES' }, strip: [], keys: [], timings: {},
  provenance: { layout: 'made-up', fingerprint: null, source: 's', generation: 1, fetchedAt: '2026-11-19T09:30:00Z', live: false, businessDate: '2026-11-19', updatedAt: null, staleAfter: null, stale: false, sutra: null, masked: 0, maskedPanels: [] },
  panels: [{ id: 'sum', kind: 'kv', title: 'Summary', area: 'main', inferred: false, empty: false, data: { fields: [{ label: 'Book', text: 'RATES' }] },
    notices: [{ id: 'partial', text: 'Partial data: 2 of 5 desks answered', tone: 'warn' }], actions: [{ id: 'approve', label: 'Approve', requires: 'ok' }] }] }"""

HOSTILE = "'<img src=x onerror=window.hit=1> <script>window.hit=2</script> [go](javascript:window.hit=3) ![t](http://tracker.invalid/p.png) a\\u202Eb'"


def test_inert_content_makes_nothing_that_can_act(browsers):
    async def go():
        async with browsers.page(1000, 800, route=router()) as pg:
            await pg.goto(ORIGIN + PAGE + "?view=V001")
            await pg.wait_for_function(READY, timeout=30000)
            await pg.evaluate("""() => { const el = document.createElement('drishti-inert'); el.id = 'inert-test'; el.setAttribute('label', 'Untrusted'); document.body.prepend(el); el.text = %s; }""" % HOSTILE)
            box = pg.locator("#inert-test")
            assert await box.locator("a, img, script, iframe, [onerror], [onclick]").count() == 0
            text = await box.text_content()
            assert "go (javascript:window.hit=3)" in text
            assert "[image: t] (http://tracker.invalid/p.png)" in text
            assert "‹U+202E RLO›" in text
            assert "<script>window.hit=2</script>" in text
            assert await pg.evaluate("window.hit === undefined")
            await pg.evaluate("() => { document.getElementById('inert-test').setAttribute('max', '10'); }")
            assert "more characters not shown" in await box.text_content()
            assert await box.get_attribute("aria-label") == "Untrusted"
            assert pg.errors == [], pg.errors
            assert await pg.evaluate("window.__csp") == []
    browsers.run(go(), timeout=120)


def test_panel_notices_and_the_historical_state(browsers):
    async def go():
        async with browsers.page(1200, 900, route=router()) as pg:
            await pg.goto(ORIGIN + PAGE + "?view=V001&shadow=0")
            await pg.wait_for_function(READY, timeout=30000)
            await pg.evaluate("""async () => {
              const C = window.Drishti.elements.kernel, H = window.__harness;
              window.__bus = C.createBus(); window.__seen = [];
              await H.paint(%s, { shadow: false, asOf: window.__bus, host: { allowed: () => true } });
              ['historical', 'blocked'].forEach((n) => H.handle.on(n, (e) => window.__seen.push([n, e.detail])));
            }""" % VM)
            await frame(pg)
            slot = pg.locator("[data-panel=sum] .drishti-notices")
            assert await slot.get_attribute("role") == "status"
            assert await slot.locator(".drishti-notice-warn").text_content() == "Partial data: 2 of 5 desks answered"
            btn = pg.locator("[data-panel=sum] [data-action=approve]")
            assert await btn.is_enabled()
            await pg.evaluate("() => window.__bus.emit('asof.changed', { value: { date: '2026-11-27' }, live: false, historical: true, actionsDisabled: true })")
            await frame(pg)
            assert await pg.locator(".dv-view.dv-historical").count() == 1
            assert "A past view · As of 2026-11-27" in await pg.locator(".dv-asof").text_content()
            assert await btn.is_disabled()
            r = await pg.evaluate("() => window.__harness.handle.fire('sum', 'action', 0).then((x) => x.effects.length)")
            assert r == 0
            assert [s[0] for s in await pg.evaluate("() => window.__seen")] == ["historical", "blocked"]
            await pg.evaluate("() => window.__bus.emit('asof.changed', { value: 'live', live: true, historical: false, actionsDisabled: false })")
            await frame(pg)
            assert await pg.locator(".dv-view.dv-historical").count() == 0
            assert await pg.locator(".dv-asof").count() == 0
            assert await btn.is_enabled()
            assert pg.errors == [], pg.errors
            assert await pg.evaluate("window.__csp") == []
    browsers.run(go(), timeout=120)


VM13 = """{ contract: '1.3', ref: { kind: 'book', id: 'RATES' }, title: { pill: 'Book', id: 'RATES' }, strip: [], keys: [], timings: {},
  maskReasons: { desk: 'not your desk' },
  provenance: { layout: 'made-up', fingerprint: null, source: 's', generation: 1, fetchedAt: '2026-11-19T09:30:00Z', live: false, businessDate: '2026-11-19', updatedAt: null, staleAfter: null, stale: false, sutra: null, masked: 1, maskedPanels: [] },
  panels: [{ id: 'sum', kind: 'kv', title: 'Summary', area: 'main', inferred: false, empty: false,
    data: { fields: [{ label: 'Book', text: 'RATES' }, { label: 'Limit', text: '\u2022\u2022\u2022', masked: { $masked: true, reason: 'desk' } }, { label: 'Old', text: '\u2022\u2022\u2022' }] },
    notices: [{ id: 'scope', text: 'Only the desks you may see', tone: 'ok' }] }] }"""


def test_contract_1_3_mask_reasons_and_a_masked_cell(browsers):
    """A 1.3 ViewModel's maskReasons give a masked Cell's chip its words; a Cell without masked is drawn as contract 1.2 drew it; a notice
    of tone ok is drawn good."""
    async def go():
        async with browsers.page(1200, 900, route=router()) as pg:
            await pg.goto(ORIGIN + PAGE + "?view=V001&shadow=0")
            await pg.wait_for_function(READY, timeout=30000)
            await pg.evaluate("""async () => { window.Drishti.elements.values.clearMaskReasons(); await window.__harness.paint(%s, { shadow: false }); }""" % VM13)
            await frame(pg)
            chips = pg.locator("[data-panel=sum] .dv-masked .drishti-mask")
            assert await chips.count() == 1
            assert await chips.first.get_attribute("aria-label") == "Restricted: not your desk"
            assert await pg.locator("[data-panel=sum] .dv-cell:not(.dv-masked)", has_text="\u2022\u2022\u2022").count() == 1
            assert await pg.locator("[data-panel=sum] .drishti-notices .drishti-notice-good").text_content() == "Only the desks you may see"
            assert pg.errors == [], pg.errors
            assert await pg.evaluate("window.__csp") == []
    browsers.run(go(), timeout=120)


OPEN = """() => {
  const I = window.Drishti.elements.inputs_forms;
  window.__answer = null;
  const o = Object.assign({ title: 'Switch off 2 engines', hash: 'sha256:abc',
    preview: [{ id: 'cva', text: 'Switch off the CVA engine', blocks: ['the nightly CVA run'], tone: 'warn' }, { id: 'esg', text: 'Switch off the ESG engine' }],
    form: { type: 'object', properties: { notify: { type: 'boolean', title: 'Tell the desks', default: true } } },
    reason: 'required', typedConfirm: 'APPLY', actions: [{ id: 'apply', label: 'Apply' }, { id: 'reject', label: 'Reject', tone: 'bad' }],
    run: (a) => { window.__ran = a; return 'done'; } }, window.__extra || {});
  I.guardedAction(o).then((a) => { window.__answer = a; });
}"""


def test_a_guarded_action_asks_for_the_reason_and_the_word_and_answers_with_its_hash(browsers):
    async def body(pg):
        await pg.evaluate("() => { window.__extra = {}; }")
        await pg.evaluate(OPEN)
        dlg = pg.locator("dialog.di-guarded")
        await dlg.wait_for()
        assert await dlg.locator(".di-guarded-item").count() == 2
        assert "Blocks: the nightly CVA run" in await dlg.text_content()
        apply = dlg.locator("[data-action=apply]")
        assert await apply.is_disabled()                                         # the word is not typed yet
        await dlg.locator("[data-guarded=typed]").fill("APPLY")
        assert await apply.is_enabled()
        await apply.click()                                                      # no reason yet: refused in words
        assert "Say why" in await dlg.locator("[id^=di-guarded-][id$=-msg]").text_content()
        assert await pg.evaluate("window.__answer") is None
        await dlg.locator("[data-guarded=reason]").fill("Quarter end freeze")
        await apply.click()
        await pg.wait_for_function("() => window.__answer !== null")
        a = await pg.evaluate("window.__answer")
        assert a["ok"] is True and a["action"] == "apply" and a["reason"] == "Quarter end freeze" and a["hash"] == "sha256:abc" and a["result"] == "done"
        assert a["values"] == {"notify": True}
        assert await pg.locator("dialog.di-guarded").count() == 0
        # the second action asks for no word; Escape walks away
        await pg.evaluate("() => { window.__extra = { reason: 'none' }; }")
        await pg.evaluate(OPEN)
        await pg.wait_for_selector("dialog.di-guarded [data-action=reject]")
        assert await pg.locator("dialog.di-guarded [data-action=reject]").is_enabled()
        await pg.keyboard.press("Escape")
        await pg.wait_for_function("() => window.__answer && window.__answer.ok === false")
        assert (await pg.evaluate("window.__answer"))["why"] == "cancelled"
        # an expired preview is refused
        await pg.evaluate("() => { window.__extra = { expiresAt: Date.now() - 1000, typedConfirm: undefined, reason: 'none' }; }")
        await pg.evaluate(OPEN)
        await pg.wait_for_selector("dialog.di-guarded")
        assert "expired" in await pg.locator(".di-guarded-expiry").text_content()
        assert await pg.locator("dialog.di-guarded [data-action=apply]").is_disabled()
        await pg.keyboard.press("Escape")
        await pg.wait_for_function("() => window.__answer && window.__answer.why === 'expired'")
    inputs_page.run(browsers, body)
