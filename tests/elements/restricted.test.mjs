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
 */
/* The restricted value, the mask chip and the notice slot (drishti-core, drishti_restricted.js) under Node, drawn into a minimal document:
   reasons are the host's words; an unknown reason is the plain mask; the text alternative, the copy text and the state; an aggregate keeps
   a shared reason; the notice slot announces a notice once and leaves an unchanged one alone. The drawn chip in a grid cell and the
   contrast of its ink are tested in test_elements_restricted_browser.py. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C_0 from '../../elements/drishti-kernel/src/drishti_index.js';
import * as C_1 from '../../elements/drishti-values/src/drishti_index.js';
const C = { ...C_0, ...C_1 };
import { formatValue } from '../../elements/drishti-grid-model/src/drishti_columns.js';

class Node_ {
  constructor(tag) { this.ownerDocument = doc; this.tag = tag; this.children = []; this.attrs = {}; this.dataset = {}; this.className = ''; this.hidden = false; this.text = ''; this.style = { setProperty() {} }; }
  setAttribute(k, v) { this.attrs[k] = v; if (k === 'hidden') { this.hidden = true; } }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener() {}
  appendChild(c) { this.children.push(c); return c; }
  removeChild(c) { this.children.splice(this.children.indexOf(c), 1); return c; }
  replaceChild(n, o) { this.children[this.children.indexOf(o)] = n; return o; }
  insertBefore(n, ref) { const i = ref ? this.children.indexOf(ref) : -1; if (i < 0) { this.children.push(n); } else { this.children.splice(i, 0, n); } return n; }
  get firstChild() { return this.children[0] || null; }
  set textContent(t) { this.text = String(t); this.children = []; }
  get textContent() { return this.text + this.children.map((c) => c.textContent).join(''); }
}
const doc = { createElement: (t) => new Node_(t), createTextNode: (t) => { const n = new Node_('#text'); n.text = t; return n; } };

test.beforeEach(() => { C.clearMaskReasons(); });

test('a restricted value carries an optional reason; the host registers its words; nothing is named in the library', () => {
  assert.deepEqual(C.maskReasons(), {});
  assert.deepEqual(C.restrictedValue(), { $masked: true });
  assert.deepEqual(C.restrictedValue('desk'), { $masked: true, reason: 'desk' });
  assert.equal(C.isMasked(C.restrictedValue('desk')), true);
  assert.equal(C.maskReason({ $masked: true, reason: 'desk' }), 'desk');
  assert.equal(C.maskReason('desk'), '');
  C.registerMaskReasons({ desk: 'your desk may not see this', '': 'x', bad: 5 });
  assert.deepEqual(C.maskReasons(), { desk: 'your desk may not see this' });
  assert.equal(C.maskWords(C.restrictedValue('desk')), 'your desk may not see this');
});

test('the labels: registered reason, unknown reason (the word is never shown), none', () => {
  C.registerMaskReasons({ desk: 'your desk may not see this' });
  assert.equal(C.maskLabel(C.restrictedValue('desk')), 'Restricted: your desk may not see this');
  assert.equal(C.maskText(C.restrictedValue('desk')), 'Restricted (desk)');
  assert.equal(C.maskLabel(C.restrictedValue('internal-name')), 'Restricted');
  assert.equal(C.maskText(C.restrictedValue('internal-name')), 'Restricted');
  assert.equal(C.maskLabel({ $masked: true }), 'Restricted');
});

test('maskChip: dots hidden from a screen reader, the words as the label and the title, the reason as data, no style attribute', () => {
  C.registerMaskReasons({ desk: 'your desk may not see this' });
  const chip = C.maskChip(doc, C.restrictedValue('desk'), { words: true });
  assert.equal(chip.getAttribute('role'), 'img');
  assert.equal(chip.getAttribute('aria-label'), 'Restricted: your desk may not see this');
  assert.equal(chip.getAttribute('title'), 'Restricted: your desk may not see this');
  assert.equal(chip.getAttribute('data-reason'), 'desk');
  assert.equal(chip.children[0].textContent, C.MASK);
  assert.equal(chip.children[0].getAttribute('aria-hidden'), 'true');
  assert.equal(chip.children[1].textContent, 'your desk may not see this');
  assert.equal('style' in chip.attrs, false);
  const plain = C.maskChip(doc, C.restrictedValue('nobody-knows'), { compact: true });
  assert.equal(plain.getAttribute('aria-label'), 'Restricted');
  assert.equal(plain.getAttribute('data-reason'), null);
  assert.match(plain.className, /drishti-mask-compact/);
  assert.equal(plain.children.length, 1);
  assert.equal(C.maskChip(doc, 'not a mask').getAttribute('aria-label'), 'Restricted');   // never throws
});

test('an aggregate over restricted members is restricted, with the reason they share', () => {
  const a = C.restrictedValue('desk'), b = C.restrictedValue('desk'), c = C.restrictedValue('role');
  assert.deepEqual(C.aggregate([1, a, 2], 'sum'), { $masked: true, reason: 'desk' });
  assert.deepEqual(C.aggregate([a, b], 'sum'), { $masked: true, reason: 'desk' });
  assert.deepEqual(C.aggregate([a, c, 3], 'avg'), { $masked: true });
  assert.deepEqual(C.aggregate([{ $masked: true }, 4], 'max'), { $masked: true });
  assert.equal(C.aggregate([1, 2, 3], 'sum'), 6);
  assert.deepEqual(C.mergeMasks([1, a, 'x']), { $masked: true, reason: 'desk' });
  assert.equal(C.aggregate(new Set([1, 2]), 'sum'), 3);                          // any iterable still
});

test('the restricted state: its words are the label; a text of its own wins', () => {
  C.registerMaskReasons({ desk: 'your desk may not see this' });
  assert.ok(C.STATES.includes('restricted'));
  const el = C.stateBlock(doc, 'restricted', { reason: 'desk' });
  assert.equal(el.getAttribute('data-state'), 'restricted');
  assert.equal(el.getAttribute('role'), 'status');
  assert.equal(el.textContent, 'Restricted: your desk may not see this');
  assert.equal(C.stateBlock(doc, 'restricted', {}).textContent, 'Restricted');
  assert.equal(C.stateBlock(doc, 'restricted', { text: 'No access' }).textContent, 'No access');
});

test('a grid cell value that is restricted is copied and exported as its words', () => {
  C.registerMaskReasons({ desk: 'x' });
  assert.equal(formatValue(C.restrictedValue('desk'), { type: 'number', format: 'amount0' }), 'Restricted (desk)');
  assert.equal(formatValue({ $masked: true }, { type: 'string' }), 'Restricted');
  assert.equal(formatValue(1234, { type: 'number', format: 'amount0' }), '1,234');
});

test('notices: cleaned, one line, tones; a bad entry is dropped, a repeated id keeps the last, an unknown tone is info', () => {
  assert.deepEqual(C.normalizeNotices([{ id: 'a', text: 'One' }, { id: 'b' }, null, { text: 'no id' }, { id: 'a', text: 'Two', tone: 'warn' }, { id: 'c', text: 'Three', tone: 'loud' }]),
    [{ id: 'a', text: 'Two', tone: 'warn' }, { id: 'c', text: 'Three', tone: 'info' }]);
  assert.deepEqual(C.normalizeNotices('nope'), []);
  assert.deepEqual(C.normalizeNotices([{ id: 'm', text: 'Muted', tone: 'muted' }, { id: 'k', text: 'Fine', tone: 'ok' }]).map((n) => n.tone), ['info', 'good'],
    'the protocol\'s and contract 1.3\'s muted and ok are info and good');
  assert.equal(C.noticeLine([{ id: 'a', text: 'Partial data' }, { id: 'b', text: 'As of 10:04' }]), 'Partial data; As of 10:04');
});

test('the notice slot is one polite status line: hidden when empty, a notice drawn in place, an unchanged one left alone', () => {
  const slot = C.noticeSlot(doc);
  assert.equal(slot.el.getAttribute('role'), 'status');
  assert.equal(slot.el.getAttribute('aria-live'), 'polite');
  assert.equal(slot.el.hidden, true);
  slot.set([{ id: 'p', text: 'Partial data: 2 of 5 answered', tone: 'warn' }, { id: 'o', text: 'As of 10:04' }]);
  assert.equal(slot.el.hidden, false);
  assert.deepEqual(slot.list().map((n) => n.id), ['p', 'o']);
  const [p, o] = slot.el.children;
  assert.match(p.className, /drishti-notice-warn/);
  slot.set([{ id: 'p', text: 'Partial data: 2 of 5 answered', tone: 'warn' }, { id: 'o', text: 'As of 10:05' }, { id: 'n', text: 'New' }]);
  assert.equal(slot.el.children[0], p);                                          // unchanged: the same node, not announced again
  assert.notEqual(slot.el.children[1], o);                                       // new words: replaced in place
  assert.equal(slot.el.children[1].textContent, 'As of 10:05');
  assert.equal(slot.el.children.length, 3);
  slot.clear();
  assert.equal(slot.el.children.length, 0);
  assert.equal(slot.el.hidden, true);
});

test('the chip is drawn in the muted ink on the second ground: that pair reads at 4.5:1 or better in every theme (WCAG 2.2 AA)', () => {
  Object.keys(C.themes()).forEach((name) => {
    const t = C.tokens(name);
    assert.ok(C.contrastRatio(t['--d-muted'], t['--d-bg-2']) >= 4.5, name);
    assert.ok(C.contrastRatio(t['--d-muted'], t['--d-surface']) >= 4.5, name);
  });
});
