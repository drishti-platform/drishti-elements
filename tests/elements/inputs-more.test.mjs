/*
 * Drishti Elements
 *
 * Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>.
 * All rights reserved.
 *
 * PROPRIETARY.
 *
 * This file is the proprietary property of Ashutosh Sinha.
 * Copying, use, modification or distribution of this file, via any medium,
 * is not permitted except with the express prior written permission of the
 * copyright holder.
 *
 * See the LICENSE file in the root of this repository.
 */
/* drishti-inputs-more without a page (node --test): a number kept to its step and bounds with no binary drift, a place on a track read as a
   value, a mask laid over typed and pasted text with the caret kept after the same character, tags split and added by the rules, a wizard's
   steps (where a person may go, what Finish waits for), the elements registered with the four form-associated ones marked, and every fixed
   label said through the words hook. The drawn controls are tested in a browser against the inputs harness. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../../elements/drishti-inputs-more/src/drishti_index.js';
import { INPUT_ELEMENTS, defineInputElements, formEntry, selectElement } from '../../elements/drishti-inputs-core/src/drishti_index.js';
import '../../elements/drishti-inputs-dates/src/drishti_index.js';

test('numbers: on the step from min, within the bounds, no binary drift', () => {
  assert.equal(M.decimalsOf(0.25), 2);
  assert.equal(M.decimalsOf(1e-7), 7);
  assert.equal(M.decimalsOf(10), 0);
  assert.equal(M.stepNumber(0.1, 2, { step: 0.1 }), 0.3);                 // not 0.30000000000000004
  assert.equal(M.stepNumber(0.2, 1, { step: 0.1 }), 0.3);
  assert.equal(M.fitNumber(7, { min: 1, step: 5 }), 6);                     // the step counts from min: 1, 6, 11
  assert.equal(M.fitNumber(12, { min: 0, max: 10, step: 3 }), 9);           // the last step under max, not max itself
  assert.equal(M.fitNumber(-4, { min: 0, max: 10 }), 0);
  assert.equal(M.fitNumber(Infinity, { min: 2 }), 2);
  assert.equal(M.stepNumber(null, 1, { min: 5, step: 1 }), 5);              // an empty field starts at min
  assert.equal(M.stepNumber(99, 10, { max: 100 }), 100);
  assert.equal(M.stepNumber(1.25, -1, { step: 0.25, min: 0 }), 1);
});

test('a track: a value\'s place and the value at a place, on the step', () => {
  assert.equal(M.ratioOf(25, 0, 100), 0.25);
  assert.equal(M.ratioOf(-5, 0, 100), 0);
  assert.equal(M.ratioOf(5, 5, 5), 0);
  assert.equal(M.valueAt(0.333, { min: 0, max: 100, step: 5 }), 35);
  assert.equal(M.valueAt(2, { min: 90, max: 99.9, step: 0.1 }), 99.9);
});

test('masks: characters kept, fixed marks put back, a typed mark skipped, the caret after the same character', () => {
  assert.deepEqual(M.applyMask('9999-99-99', '20261229'), { text: '2026-12-29', raw: '20261229', complete: true, slots: 8 });
  assert.equal(M.applyMask('9999-99-99', '2026-1').text, '2026-1');
  assert.equal(M.applyMask('9999-99-99', '2026').text, '2026');           // the mark after the last character waits for the next
  assert.equal(M.applyMask('(999) 999-9999', '555x12').text, '(555) 12');  // a letter in a digit's slot is dropped
  assert.equal(M.applyMask('AA-999999', 'gb123456', { upper: true }).text, 'GB-123456');
  assert.equal(M.applyMask('+1 (999)', '+1 (2').text, '+1 (2');            // the 1 of the fixed "+1" is not taken as typed
  assert.equal(M.applyMask('\\A9', 'A7').text, 'A7');                      // \A is a fixed A
  assert.equal(M.applyMask('99', '').complete, false);
  assert.equal(M.maskPlaceholder('(999) 999'), '(___) ___');
  assert.equal(M.caretAfter('9999-99-99', 4), 5);                          // after "2026-": the next digit goes in its slot
  assert.equal(M.caretAfter('9999-99-99', 8), 10);
  assert.equal(M.caretAfter('(999)', 0), 1);
  assert.equal(M.keptBefore('9999-99-99', '2026-12-29', 6), 5);
});

test('tags: split at the separators, duplicates in any case, max and a check refused with their reason', () => {
  assert.deepEqual(M.splitTags(' rates, fx;\ncredit ,, '), ['rates', 'fx', 'credit']);
  assert.deepEqual(M.splitTags('a|b', ['|']), ['a', 'b']);
  const r = M.addTags(['Rates'], ['rates', 'FX', 'EQ', 'Cmdty'], { max: 3, check: (t) => (t === 'EQ' ? 'no equities' : null) });
  assert.deepEqual(r.tags, ['Rates', 'FX', 'Cmdty']);
  assert.deepEqual(r.added, ['FX', 'Cmdty']);
  assert.deepEqual(r.refused, [{ tag: 'rates', why: 'duplicate' }, { tag: 'EQ', why: 'no equities' }]);
  assert.deepEqual(M.addTags(r.tags, ['Metals'], { max: 3 }).refused, [{ tag: 'Metals', why: 'max' }]);
  assert.deepEqual(M.addTags(['a'], ['A'], { unique: false }).tags, ['a', 'A']);
});

test('a wizard: linear steps open as the ones before are done, back to any, Finish waits for the steps that are not optional', () => {
  const w = new M.WizardModel([{ id: 'who' }, { id: 'what' }, { id: 'skip', disabled: true }, { id: 'notes', optional: true }, { id: 'check' }]);
  assert.equal(w.current(), 'who');
  assert.equal(w.canGo('what'), true);                                      // the next step (the current one's check is the caller's)
  assert.equal(w.canGo('notes'), false);
  assert.equal(w.canGo('skip'), false);
  assert.equal(w.go('what'), true);
  assert.deepEqual(w.states().map((s) => s.state), ['done', 'current', 'locked', 'open', 'locked']);
  assert.equal(w.nextId(), 'notes');                                        // the disabled step is skipped
  assert.equal(w.go('who'), true);
  assert.equal(w.canGo('notes'), false);                                    // "what" is not done: it was left by Back
  assert.deepEqual(w.missing(true), ['what', 'check']);
  const free = new M.WizardModel([{ id: 'a' }, { id: 'b' }, { id: 'c' }], { linear: false, value: 'b' });
  assert.equal(free.current(), 'b');
  assert.equal(free.canGo('c'), true);
  assert.equal(free.isLast(), false);
  assert.equal(free.previousId(), 'a');
});

test('the elements: six registered; the value controls and the everyday inputs form-associated, a form value from each', () => {
  ['drishti-number', 'drishti-slider', 'drishti-masked', 'drishti-tags', 'drishti-accordion', 'drishti-wizard'].forEach((t) => assert.equal(typeof INPUT_ELEMENTS[t], 'function', t));
  const defs = new Map();
  class HTMLElement {}
  defineInputElements({ get: (t) => defs.get(t), define: (t, c) => defs.set(t, c) }, { HTMLElement: HTMLElement });
  const form = ['drishti-number', 'drishti-slider', 'drishti-masked', 'drishti-tags', 'drishti-select', 'drishti-multiselect', 'drishti-combobox', 'drishti-switch',
    'drishti-tree-picker', 'drishti-date', 'drishti-date-range', 'drishti-time', 'drishti-datetime'];
  form.forEach((t) => assert.equal(defs.get(t).formAssociated, true, t));
  ['drishti-accordion', 'drishti-wizard', 'drishti-file-drop', 'drishti-button', 'drishti-tabs'].forEach((t) => assert.equal(defs.get(t).formAssociated, false, t));
  assert.equal(M.NumberInput.prototype.formValue.call({ value: 1.5 }), '1.5');
  assert.equal(M.NumberInput.prototype.formValue.call({ value: null }), null);
  assert.equal(M.Slider.prototype.formValue.call({ list: () => [10, 20] }), '10,20');
});

/* ---- the drawn controls over the small DOM stand-in of the tests (tests/support/fake_dom.mjs): structure, ARIA and keys ---------------- */
import { makeDoc, El } from '../support/fake_dom.mjs';
if (!El.prototype.append) { El.prototype.append = function (...nodes) { nodes.forEach((n) => this.appendChild(n)); }; }
if (!El.prototype.dispatchEvent) { El.prototype.dispatchEvent = function (e) { (this.seen = this.seen || []).push(e); return true; }; }

function page() {
  const doc = makeDoc();
  doc.defaultView = { CustomEvent: class { constructor(t, i) { this.type = t; this.detail = i && i.detail; } }, getComputedStyle: () => ({ direction: 'ltr' }) };
  return { doc: doc, host: doc.body.appendChild(doc.createElement('div')) };
}
const said = (host, type) => (host.seen || []).filter((e) => e.type === type).map((e) => e.detail);

test('the number input: a spin button with its value, keys, a typed figure and a refusal in words', () => {
  const { host } = page();
  const n = new M.NumberInput(host, { label: 'Notional', value: '2500000', min: 0, step: 100000 });
  const f = host.querySelector('.di-number-field');
  assert.equal(f.getAttribute('role'), 'spinbutton');
  assert.equal(f.getAttribute('aria-valuenow'), '2500000');
  assert.equal(f.value, '2,500,000');
  f.dispatch('keydown', { key: 'ArrowUp' });
  assert.equal(n.getValue(), 2600000);
  f.dispatch('keydown', { key: 'PageDown' });
  assert.equal(n.getValue(), 1600000);
  f.dispatch('keydown', { key: 'Home' });
  assert.equal(n.getValue(), 0);
  assert.equal(host.querySelector('.di-number-down').disabled, true);
  f.value = '1.5m'; f.dispatch('keydown', { key: 'Enter' });
  assert.equal(n.getValue(), 1500000);
  f.value = 'lots'; f.dispatch('blur');
  assert.equal(f.getAttribute('aria-invalid'), 'true');
  assert.match(host.querySelector('.di-msg').textContent, /Not a number/);
  assert.equal(n.validity().flags.badInput, true);
  assert.deepEqual(said(host, 'drishti:change').map((d) => d.value), [2600000, 1600000, 0, 1500000]);
  assert.equal(n.formValue(), '1500000');
});

test('the slider and the range: thumbs with their values, keys, bounds, thumbs that never cross', () => {
  const { host } = page();
  const s = new M.Slider(host, { label: 'Confidence level', min: 90, max: 99.9, step: 0.1, value: 99, suffix: '%' });
  const t = host.querySelector('.di-slider-thumb');
  assert.equal(t.getAttribute('role'), 'slider');
  assert.equal(t.getAttribute('aria-valuetext'), '99.0%');
  t.dispatch('keydown', { key: 'ArrowRight' });
  assert.equal(s.getValue(), 99.1);
  t.dispatch('keydown', { key: 'End' }); t.dispatch('keydown', { key: 'ArrowUp' });
  assert.equal(s.getValue(), 99.9);
  const r = page();
  const range = new M.Slider(r.host, { label: 'Tenor', min: 0, max: 30, value: [2, 10] });
  const [lo, hi] = r.host.querySelectorAll('.di-slider-thumb');
  assert.equal(lo.getAttribute('aria-label'), 'Tenor, low');
  lo.dispatch('keydown', { key: 'End' });
  assert.deepEqual(range.getValue(), [10, 10]);
  assert.equal(hi.getAttribute('aria-valuemin'), '10');
  hi.dispatch('keydown', { key: 'PageUp' });
  assert.deepEqual(range.getValue(), [10, 13]);                             // a big step: a tenth of the track
  assert.equal(range.formValue(), '10,13');
});

test('the masked input: marks put in as typed, Backspace over a mark, an incomplete value named', () => {
  const { doc, host } = page();
  const m = new M.MaskedInput(host, { label: 'Account', mask: 'AA-999999', required: true });
  const f = host.querySelector('.di-masked-field');
  assert.equal(f.getAttribute('placeholder'), '__-______');
  assert.equal(m.validity().flags.valueMissing, true);
  doc.activeElement = f;
  f.setSelectionRange = (a) => { f.selectionStart = f.selectionEnd = a; };
  const type = (text) => { f.value = f.value.slice(0, f.selectionStart || f.value.length) + text; f.selectionStart = f.selectionEnd = f.value.length; f.dispatch('input'); };
  type('ab1');
  assert.equal(f.value, 'ab-1');
  assert.equal(f.selectionStart, 4);
  type('2x345');
  f.dispatch('blur');
  assert.match(host.querySelector('.di-msg').textContent, /Incomplete: 1 more characters/);
  type('6');
  assert.equal(m.getValue(), 'ab-123456');
  assert.equal(m.isComplete(), true);
  const d = page(), dm = new M.MaskedInput(d.host, { mask: '9999-99-99', value: '20261229' }), df = d.host.querySelector('.di-masked-field');
  d.doc.activeElement = df;
  df.setSelectionRange = (a) => { df.selectionStart = df.selectionEnd = a; };
  df.selectionStart = df.selectionEnd = 5;                                    // just after the first mark: the 6 goes, the rest moves up
  df.dispatch('keydown', { key: 'Backspace' });
  assert.equal(df.value, '2021-22-9');
  assert.equal(df.selectionStart, 3);
  assert.equal(dm.getRaw(), '2021229');
});

test('the tags input: separators add, a duplicate and the most are refused in words, the tags by keyboard', () => {
  const { doc, host } = page();
  const t = new M.TagsInput(host, { label: 'Desks', value: ['Rates'], max: 3 });
  const f = host.querySelector('.di-tags-field');
  assert.equal(host.querySelector('.di-tags-list').getAttribute('role'), 'list');
  f.value = 'FX'; f.dispatch('keydown', { key: ',' });
  assert.deepEqual(t.getValue(), ['Rates', 'FX']);
  f.value = 'rates'; f.dispatch('keydown', { key: 'Enter' });
  assert.match(host.querySelector('.di-msg').textContent, /rates is already there/);
  f.value = 'Credit; Repo'; f.dispatch('input');
  assert.deepEqual(t.getValue(), ['Rates', 'FX', 'Credit']);
  assert.match(host.querySelector('.di-msg').textContent, /At most 3 tags/);
  f.value = ''; f.dispatch('keydown', { key: 'Backspace' });
  assert.equal(doc.activeElement.getAttribute('aria-label'), 'Remove Credit');
  doc.activeElement.dispatch('keydown', { key: 'ArrowLeft' });
  assert.equal(doc.activeElement.getAttribute('aria-label'), 'Remove FX');
  doc.activeElement.dispatch('keydown', { key: 'Delete' });
  assert.deepEqual(t.getValue(), ['Rates', 'Credit']);
  assert.deepEqual(said(host, 'drishti:change').map((d) => [d.added, d.removed]), [[['FX'], []], [['Credit'], []], [[], ['FX']]]);
});

test('the accordion: headings with buttons over regions, keys between headings, one at a time when single', () => {
  const { doc, host } = page();
  let made = 0;
  const a = new M.Accordion(host, { label: 'Trade', value: ['a'], level: 4, sections: [{ id: 'a', label: 'Economics', content: 'A' },
    { id: 'b', label: 'Parties', content: () => { made++; return 'B'; } }, { id: 'c', label: 'Audit', disabled: true }, { id: 'd', label: 'Notes' }] });
  const btns = host.querySelectorAll('.di-acc-btn');
  assert.equal(btns[0].parentNode.tagName, 'H4');
  assert.equal(btns[0].getAttribute('aria-expanded'), 'true');
  const panel = host.querySelector('[id="' + btns[0].getAttribute('aria-controls') + '"]');
  assert.equal(panel.getAttribute('role'), 'region');
  assert.equal(panel.getAttribute('aria-labelledby'), btns[0].getAttribute('id'));
  btns[1].click();
  assert.deepEqual(a.getValue(), ['a', 'b']);
  assert.equal(made, 1);
  btns[1].dispatch('keydown', { key: 'ArrowDown' });
  assert.equal(doc.activeElement, btns[3]);                                 // the disabled section skipped
  btns[3].dispatch('keydown', { key: 'ArrowDown' });
  assert.equal(doc.activeElement, btns[0]);                                 // round to the first
  const one = page();
  const s = new M.Accordion(one.host, { single: true, collapsible: false, sections: [{ id: 'x', label: 'X' }, { id: 'y', label: 'Y' }] });
  assert.deepEqual(s.getValue(), ['x']);                                    // never none
  one.host.querySelectorAll('.di-acc-btn')[1].click();
  assert.deepEqual(s.getValue(), ['y']);
  one.host.querySelectorAll('.di-acc-btn')[1].click();
  assert.deepEqual(s.getValue(), ['y']);
});

test('the wizard: a refused step stays with its words, Next moves and focuses the heading, Finish waits for the required steps', async () => {
  const { doc, host } = page();
  let ok = false;
  const w = new M.Wizard(host, { label: 'New limit', steps: [{ id: 'desk', label: 'Desk', check: () => (ok ? null : 'Name the desk') },
    { id: 'amount', label: 'Amount', check: () => Promise.resolve(true) }, { id: 'note', label: 'Note', optional: true }, { id: 'review', label: 'Review' }] });
  const cur = () => host.querySelectorAll('.di-wiz-link').find((a) => a.getAttribute('aria-current') === 'step').dataset.step;
  assert.equal(cur(), 'desk');
  assert.equal(host.querySelectorAll('.di-wiz-link').find((a) => a.dataset.step === 'review').disabled, true);
  assert.equal(await w.next(), false);
  assert.equal(host.querySelector('.di-wiz-msg').textContent, 'Name the desk');
  assert.equal(host.querySelector('.di-wiz-msg').getAttribute('role'), 'alert');
  ok = true;
  assert.equal(await w.next(), true);
  assert.equal(cur(), 'amount');
  assert.equal(doc.activeElement.textContent, 'Amount');
  assert.equal(doc.activeElement.tagName, 'H2');
  assert.equal(await w.next(), true);
  assert.equal(w.back(), true);
  assert.equal(cur(), 'amount');
  assert.equal(await w.goTo('review'), false);                              // the optional note is not done: review stays locked
  w.setValue('review');
  assert.equal(host.querySelector('.di-wiz-next').hidden, true);
  assert.equal(await w.finish(), true);
  assert.deepEqual(said(host, 'drishti:step').map((d) => d.value), ['amount', 'note', 'amount']);
  assert.deepEqual(said(host, 'drishti:finish').map((d) => d.value), ['review']);
});

test('formEntry: the one rule for a form value of the everyday inputs', () => {
  class FD { constructor() { this.list = []; } append(k, v) { this.list.push([k, v]); } }
  assert.equal(formEntry(null, 'x', FD), null);
  assert.equal(formEntry('', 'x', FD), null);
  assert.equal(formEntry(false, 'live', FD), null);                         // a switch that is off is not submitted, as a checkbox
  assert.equal(formEntry(true, 'live', FD), 'on');
  assert.equal(formEntry('USD', 'ccy', FD), 'USD');
  assert.equal(formEntry(10, 'n', FD), '10');
  assert.deepEqual(formEntry(['USD', 'EUR'], 'ccys', FD).list, [['ccys', 'USD'], ['ccys', 'EUR']]);
  assert.equal(formEntry([], 'ccys', FD), null);
  assert.equal(formEntry(['a', 'b'], 'x', null), 'a,b');
  assert.equal(formEntry({ value: 'C1', label: 'Acme Bank' }, 'cpty', FD), 'C1');   // a combobox's pick: its value
  assert.equal(formEntry({ from: '2026-11-02', to: '2026-11-06', preset: null }, 'p', FD), '2026-11-02/2026-11-06');
  assert.equal(formEntry({ from: null, to: null, preset: null }, 'p', FD), null);
});

test('a mixed mask: a character removed in the middle moves the rest up, and one that no longer fits its slot is dropped (one rule: applyMask)', () => {
  const { doc, host } = page();
  const m = new M.MaskedInput(host, { mask: 'AA-999999', value: 'ab123456' });
  const f = host.querySelector('.di-masked-field');
  doc.activeElement = f;
  f.setSelectionRange = (a) => { f.selectionStart = f.selectionEnd = a; };
  f.selectionStart = f.selectionEnd = 3;                                    // just after the mark: the b goes, the digits cannot take a letter's slot
  f.dispatch('keydown', { key: 'Backspace' });
  assert.equal(f.value, 'a');
  assert.equal(m.getRaw(), 'a');
  assert.equal(M.applyMask('AA-999999', 'a123456').text, 'a');
});

test('the number input and the slider send change with the value their manifests bind (el.number, el.slider: @bind value change value)', async () => {
  const { readFileSync } = await import('node:fs');
  const kinds = JSON.parse(readFileSync(new URL('../../elements/drishti_kinds.json', import.meta.url), 'utf8')).kinds;
  const kind = (k) => kinds.find((x) => x.kind === k);
  for (const k of ['el.number', 'el.slider']) {
    assert.deepEqual(kind(k).bind, { value: { event: 'change', detail: 'value' } }, k);
    assert.deepEqual(Object.keys(kind(k).eventDetail.change.detail.properties), ['value'], k);
  }
  const a = page();
  const n = new M.NumberInput(a.host, { label: 'Limit', value: 5, step: 1 });
  a.host.querySelector('.di-number-field').dispatch('keydown', { key: 'ArrowUp' });
  const f = a.host.querySelector('.di-number-field'); f.value = ''; f.dispatch('keydown', { key: 'Enter' });
  assert.deepEqual(said(a.host, 'drishti:change'), [{ value: 6 }, { value: n.getValue() }]);
  assert.equal(n.getValue(), null);                                         // an emptied field sends null: the manifest's number | null
  const b = page();
  const s = new M.Slider(b.host, { label: 'Level', min: 0, max: 10, value: 4 });
  b.host.querySelector('.di-slider-thumb').dispatch('keydown', { key: 'ArrowRight' });
  assert.deepEqual(said(b.host, 'drishti:change'), [{ value: 5 }]);
  const c = page();
  const r = new M.Slider(c.host, { label: 'Tenor', min: 0, max: 30, value: [2, 10] });
  c.host.querySelectorAll('.di-slider-thumb')[1].dispatch('keydown', { key: 'ArrowRight' });
  assert.deepEqual(said(c.host, 'drishti:change'), [{ value: [2, 11] }]);
  assert.deepEqual(r.getValue(), [2, 11]);
});

test('a button\'s attrs and data and a form field\'s hook pass the kernel\'s attrAllowed: on* handlers and style are refused', async () => {
  const { Button } = await import('../../elements/drishti-inputs-core/src/drishti_index.js');
  const { applyHook } = await import('../../elements/drishti-inputs-forms/src/drishti_index.js');
  const { host } = page();
  const b = new Button(host, { label: 'Go', attrs: { onclick: 'steal()', style: 'color:red', 'aria-controls': 'p1', tabindex: '0', OnMouseOver: 'x()' },
    data: { ok: '1', 'bad key': '2', 'x"onclick': '3' } });
  const el = b.button;
  assert.equal(el.getAttribute('onclick'), null);
  assert.equal(el.getAttribute('style'), null);
  assert.equal(el.getAttribute('OnMouseOver') || el.getAttribute('onmouseover'), null);
  assert.equal(el.getAttribute('aria-controls'), 'p1');
  assert.equal(el.getAttribute('tabindex'), '0');
  assert.equal(el.getAttribute('data-ok'), '1');
  assert.equal(el.getAttribute('data-bad key'), null);
  const f = page().doc.createElement('input');
  applyHook(f, { onfocus: 'x()', style: 'display:none', 'data-field': 'limit', 'aria-label': 'Limit' });
  assert.equal(f.getAttribute('onfocus'), null);
  assert.equal(f.getAttribute('style'), null);
  assert.equal(f.getAttribute('data-field'), 'limit');
  assert.equal(f.getAttribute('aria-label'), 'Limit');
  // what the console writes stays: {'aria-label': name} (drishti_forms.js), data-* names with hyphens (admin_forms collab_toggle), class
  const g = page().doc.createElement('input');
  applyHook(g, { 'aria-label': 'Desk', 'aria-describedby': 'h1', 'data-acol-hidden-only': '', class: 'acol-check wide' });
  assert.equal(g.getAttribute('aria-label'), 'Desk');
  assert.equal(g.getAttribute('aria-describedby'), 'h1');
  assert.equal(g.getAttribute('data-acol-hidden-only'), '');
  assert.ok(g.classList.contains('acol-check') && g.classList.contains('wide'));
  const s = page().doc.createElement('input');
  applyHook(s, 'acol-active-holds');
  assert.equal(s.getAttribute('data-acol-active-holds'), '');
});

/** a page whose createElement makes the defined <drishti-select> (as an upgraded element), with the internals a form reads */
function formPage() {
  const { doc } = page(), defs = new Map(), made = [];
  class HTMLElement extends El {
    constructor() { super('drishti-select', doc); }
    attachInternals() { const f = { value: null, setFormValue(v) { f.value = v; }, setValidity() {} }; return f; }
  }
  defineInputElements({ get: (t) => defs.get(t), define: (t, c) => defs.set(t, c) }, { HTMLElement: HTMLElement });
  const plain = doc.createElement;
  doc.createElement = (t) => { if (t !== 'drishti-select') { return plain(t); } const e = new (defs.get(t))(); made.push(e); return e; };
  return doc;
}
const hiddenInputs = (box) => box.querySelectorAll('input').filter((i) => i.getAttribute('type') === 'hidden');

test('selectElement: a name given once, in the attributes or the options or both, is one form field, kept in step and reset with the form', () => {
  [[{}, { name: 'ccy' }], [{ name: 'ccy' }, {}], [{ name: 'ccy' }, { name: 'ccy' }]].forEach(([opts, attrs]) => {
    const box = selectElement(formPage(), Object.assign({ options: ['USD', 'EUR', 'INR'], value: 'EUR' }, opts), attrs);
    assert.equal(box.getAttribute('name'), 'ccy');
    assert.equal(hiddenInputs(box).length, 0, 'the element is the field: no second one of the name');
    assert.equal(box.internals.value, 'EUR');
    box.value = 'INR';
    assert.equal(box.internals.value, 'INR');
    box.component.setValue('USD');                                          // set on the component: no change event, the form still follows
    assert.equal(box.internals.value, 'USD');
    box.component.setOptions(['GBP', 'CHF']);
    assert.equal(box.internals.value, 'GBP');
    box.component.setOptions(['USD', 'EUR', 'INR']);
    box.formResetCallback();                                                // form.reset()
    assert.equal(box.internals.value, 'EUR');
    assert.equal(box.value, 'EUR');
  });
});

test('selectElement without custom elements: one hidden input of the name carries the value', () => {
  [[{}, { name: 'ccy' }], [{ name: 'ccy' }, {}], [{ name: 'ccy' }, { name: 'ccy' }]].forEach(([opts, attrs]) => {
    const { doc } = page();
    const box = selectElement(doc, Object.assign({ options: ['USD', 'EUR'] }, opts), attrs);
    assert.equal(hiddenInputs(box).length, 1);
    assert.equal(hiddenInputs(box)[0].getAttribute('name'), 'ccy');
  });
});
