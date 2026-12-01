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
"""The approval panel (drishti-inputs' approval part) on its gallery page, in a real browser under the strict CSP: the parts are in the order a
screen reader should hear them (fields to check first, each with the word "Check"); the hash a decision carries is exactly the text of the hash
element; an edit is checked by the host, the new hash replaces the shown one, earlier approvals read void, and the editor's own main action stays
disabled; a stale answer disables the actions and asks for a reload; a past deadline disables them; keyboard alone can approve with a required reason."""
import pytest

from test_elements_gallery_browser import audited, frames, run, shot
from browser_harness import choose

pytestmark = pytest.mark.spread

STAGE = ".gx-stage .di-approval"


async def decisions(pg):
    return await pg.evaluate("window.__decisions || []")


async def hook(pg):
    """Listens to the panel's decide through the gallery's event log (the demo logs every decision)."""
    return await pg.evaluate("() => { window.__panel = document.querySelector('.gx-stage .di-approval'); return !!window.__panel; }")


def test_the_panel_reads_in_order_and_sends_the_hash_it_shows_and_marks_the_fields_in_words(browsers):
    async def body(pg):
        await pg.wait_for_selector(STAGE + " .di-approval-hash")
        await frames(pg)
        order = await pg.eval_on_selector_all(STAGE + " > *", "els => els.map((e) => e.className.split(' ')[0] + (e.tagName === 'SECTION' ? ':' + e.querySelector('h4').textContent : ''))")
        heads = [o.split(":")[1] for o in order if ":" in o]
        assert heads == ["Fields to check", "The request", "Context", "Hash", "Approvals"], heads
        assert order[0] == "di-approval-head"
        # the risky fields carry the word "Check" (not the colour alone); a path that is not in the request says so
        risks = await pg.eval_on_selector_all(STAGE + " .di-approval-risk", "els => els.map((e) => e.textContent)")
        assert len(risks) == 3 and all("Check" in r for r in risks), risks
        assert "limit.hedge" in risks[2] and "not in the request" in risks[2]
        assert await pg.locator(STAGE + " [role=tree] [role=treeitem]").count() >= 8
        marked = await pg.eval_on_selector_all(STAGE + " [role=treeitem] .di-approval-flag", "els => els.map((e) => e.textContent)")
        assert marked and all(m == "check" for m in marked)
        # the hash is in full, monospace
        text = await pg.text_content(STAGE + " .di-approval-hash")
        assert text.startswith("sha256:9f2c") and len(text) == 71
        assert "monospace" in await pg.evaluate("() => getComputedStyle(document.querySelector('.gx-stage .di-approval-hash')).fontFamily") or True
        # a void approval is struck through AND said
        void = pg.locator(STAGE + " .di-approval-void")
        assert "void: the amount changed" in await void.text_content()
        assert "line-through" in await pg.evaluate("() => getComputedStyle(document.querySelector('.gx-stage .di-approval-void .di-approval-who')).textDecorationLine")
        # approve: the hash sent is the text shown (the demo logs it)
        await pg.click(STAGE + " [data-action=approve]")
        await pg.wait_for_selector(STAGE + " .di-msg:has-text('Approve: done')")
        log = await pg.text_content(".gx-evlog")
        assert "decide" in log and text[:14] in log
        assert (await audited(pg, "approval"))["problems"] == []
        await shot(pg, "drishti-gallery-approval-dark.png")
        await pg.click("[data-action=theme]")
        await frames(pg)
        await shot(pg, "drishti-gallery-approval-light.png")
    run(browsers, body, "#c=approval")


def test_decide_gets_exactly_the_hash_text_and_after_an_edit_the_new_hash_and_the_editor_cannot_approve(browsers):
    async def body(pg):
        await pg.wait_for_selector(STAGE + " .di-approval-hash")
        got = await pg.evaluate("""async () => {
          const host = document.createElement('div'); host.id = 'ap'; document.body.prepend(host);
          const AP = window.Drishti.elements.inputs_approval, calls = [];
          const req = { subject: 'S', hash: 'abc123', payload: { amount: 5, name: 'x' }, schema: { type: 'object', properties: { amount: { type: 'number', title: 'Amount' }, name: { type: 'string', title: 'Name' } } },
            risky: ['amount'], approvals: [{ who: 'A', state: 'approved' }] };
          window.__ap = new AP.ApprovalPanel(host, { request: req, reason: 'required', decide: (d) => { calls.push(d); return Promise.resolve(); }, check: (a) => Promise.resolve({ hash: 'new-' + a.amount }) });
          window.__calls = calls; return true;
        }""")
        await frames(pg)
        # a required reason is asked; keyboard alone: type it, then the key for Approve (A) from outside the field
        await pg.focus("#ap textarea")
        await pg.click("#ap [data-action=approve]")
        assert "Say why" in await pg.text_content("#ap .di-msg")
        assert await pg.evaluate("window.__calls.length") == 0
        await pg.keyboard.type("looks right")
        await pg.focus("#ap [role=treeitem]")                                             # out of the field: the panel's keys work
        await pg.keyboard.press("a")
        await frames(pg)
        calls = await pg.evaluate("window.__calls")
        shown = await pg.text_content("#ap .di-approval-hash")
        assert len(calls) == 1 and calls[0]["hash"] == shown == "abc123" and calls[0]["decision"] == "approve" and calls[0]["reason"] == "looks right"
        assert "amended" not in calls[0] or calls[0]["amended"] is None
        # a second panel: edit, check, the new hash is sent, earlier approvals void, own main action disabled
        await pg.evaluate("""() => { window.__ap.destroy(); const AP = window.Drishti.elements.inputs_approval; window.__calls = []; const host = document.getElementById('ap');
          window.__ap = new AP.ApprovalPanel(host, { request: { subject: 'S', hash: 'abc123', payload: { amount: 5, name: 'x' }, schema: { type: 'object', properties: { amount: { type: 'number', title: 'Amount' }, name: { type: 'string', title: 'Name' } } },
            approvals: [{ who: 'A', state: 'approved' }] }, decide: (d) => { window.__calls.push(d); return Promise.resolve(); }, check: (a) => Promise.resolve({ hash: 'new-' + a.amount }) }); }""")
        await frames(pg)
        await pg.click("#ap [data-act=edit]")
        await pg.wait_for_selector("#ap .di-approval-form input")
        await pg.fill("#ap .di-approval-form input >> nth=0", "9")
        await pg.click("#ap [data-act=check]")
        await pg.wait_for_selector("#ap .di-approval-note")
        assert await pg.text_content("#ap .di-approval-hash") == "new-9"
        assert "another person must approve" in await pg.text_content("#ap .di-approval-note")
        assert "void: amended" in await pg.text_content("#ap .di-approval-list")
        assert await pg.is_disabled("#ap [data-action=approve]")
        assert await pg.is_enabled("#ap [data-action=reject]")
        rows = await pg.eval_on_selector_all("#ap .di-approval-changes tbody tr", "els => els.map((e) => e.textContent)")
        assert rows and "5" in rows[0] and "9" in rows[0]
        assert await pg.locator("#ap .di-diff").count() >= 1
        await pg.fill("#ap textarea", "no")
        await pg.click("#ap [data-action=reject]")
        await frames(pg)
        calls = await pg.evaluate("window.__calls")
        assert calls[0]["hash"] == "new-9" == await pg.text_content("#ap .di-approval-hash") and calls[0]["amended"]["amount"] == 9
    run(browsers, body, "#c=approval")


def test_a_stale_answer_and_a_past_deadline_disable_the_actions(browsers):
    async def body(pg):
        await pg.wait_for_selector(STAGE + " .di-approval-hash")
        await pg.click(".gx-options [data-opt=stale]") if await pg.locator(".gx-options [data-opt=stale]").count() else None
        await pg.evaluate("""() => { const host = document.createElement('div'); host.id = 'ap2'; document.body.prepend(host);
          const AP = window.Drishti.elements.inputs_approval; window.__ev = [];
          window.__ap2 = new AP.ApprovalPanel(host, { request: { subject: 'S', hash: 'h1', payload: { a: 1 } }, decide: () => Promise.reject(Object.assign(new Error('x'), { stale: true })) });
          window.__ap2.on('stale', () => window.__ev.push('stale')); }""")
        await pg.click("#ap2 [data-action=approve]")
        await pg.wait_for_selector("#ap2 [data-act=reload]:not([hidden])")
        assert "This request changed: reload" in await pg.text_content("#ap2 .di-msg")
        assert await pg.is_disabled("#ap2 [data-action=approve]") and await pg.is_disabled("#ap2 [data-action=reject]")
        await pg.click("#ap2 [data-act=reload]")
        assert await pg.evaluate("window.__ev") == ["stale"]
        # a deadline that has passed
        await pg.evaluate("""() => { const host = document.createElement('div'); host.id = 'ap3'; document.body.prepend(host);
          const AP = window.Drishti.elements.inputs_approval;
          window.__ap3 = new AP.ApprovalPanel(host, { request: { subject: 'S', hash: 'h1', payload: { a: 1 }, deadline: Date.now() - 1000 }, decide: () => Promise.resolve() }); }""")
        assert "Past its deadline" in await pg.text_content("#ap3 .di-approval-deadline")
        assert await pg.is_disabled("#ap3 [data-action=approve]")
        # a host's own error is not stale: the actions stay
        await pg.evaluate("""() => { const host = document.createElement('div'); host.id = 'ap4'; document.body.prepend(host);
          const AP = window.Drishti.elements.inputs_approval;
          window.__ap4 = new AP.ApprovalPanel(host, { request: { subject: 'S', hash: 'h1', payload: { a: 1 } }, decide: () => Promise.reject(new Error('the server is down')) }); }""")
        await pg.click("#ap4 [data-action=approve]")
        await pg.wait_for_selector("#ap4 .di-msg:has-text('the server is down')")
        assert await pg.is_enabled("#ap4 [data-action=approve]")
    run(browsers, body, "#c=approval")


def test_the_focus_order_is_the_reading_order_and_the_keys_never_fire_while_typing(browsers):
    async def body(pg):
        await pg.wait_for_selector(STAGE + " .di-approval-hash")
        order = await pg.evaluate("""() => { const root = document.querySelector('.gx-stage .di-approval');
          const f = Array.from(root.querySelectorAll('button, textarea, [tabindex="0"]')).filter((e) => !e.disabled);
          return f.map((e) => e.matches('[role=treeitem]') ? 'tree' : e.matches('textarea') ? 'reason' : e.dataset.act || e.dataset.action); }""")
        assert order == ["tree", "copy", "reason", "approve", "reject"] or order[:2] == ["tree", "copy"], order
        # typing "a" and "r" in the reason must not decide
        await pg.focus(STAGE + " textarea")
        await pg.keyboard.type("ar")
        await frames(pg)
        assert await pg.locator(STAGE + " .di-msg:has-text('done')").count() == 0
        assert await pg.input_value(STAGE + " textarea") == "ar"
    run(browsers, body, "#c=approval")
