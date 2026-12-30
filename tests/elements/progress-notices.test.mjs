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
/* Elements 5.3, <drishti-progress> and <drishti-notice-list> without a browser (node --test, a small fake DOM of this file): run rows kept
   to their shape, the end events once per run and never for a run ended when first seen, Cancel that only raises an event, the redraw cap
   with the newest rows drawn, notices with typed fields and an unread mark, open and mark carrying the key alone, the keyboard, focus kept
   inside the list only, text only (markup stays text). The contracts are docs/element-contracts/drishti-progress.md and
   drishti-notice-list.md; the drawn look and axe run in the browser suite once S16 registers the elements. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../../staging/drishti-inputs-more/src/drishti_runs-model.js';
import { Progress } from '../../staging/drishti-inputs-more/src/drishti_progress.js';
import { NoticeList } from '../../staging/drishti-inputs-more/src/drishti_notice-list.js';

// ---- a fake DOM: enough of Document, Element, events and timers for these two components ----------------------------------------------
class FakeEvent { constructor(type, init) { this.type = type; Object.assign(this, init || {}); this.defaultPrevented = false; } preventDefault() { this.defaultPrevented = true; } }
class FakeCustomEvent extends FakeEvent { constructor(type, init) { super(type, init); this.detail = (init || {}).detail; } }
class FakeText { constructor(doc, t) { this.ownerDocument = doc; this.nodeType = 3; this.data = String(t); this.parentNode = null; } get textContent() { return this.data; } }
class FakeEl {
  constructor(doc, tag) {
    this.ownerDocument = doc; this.tagName = tag.toUpperCase(); this.nodeType = 1; this.childNodes = []; this.parentNode = null; this.attrs = {}; this.listeners = {};
    this.dataset = {}; const props = {}; this.style = { setProperty: (k, v) => { props[k] = v; }, getPropertyValue: (k) => props[k] || '', props: props, cssText: '' };
    const self = this;
    this.classList = {
      add: (...c) => { const s = new Set(self.className.split(/\s+/).filter(Boolean)); c.forEach((x) => s.add(x)); self.className = [...s].join(' '); },
      remove: (...c) => { self.className = self.className.split(/\s+/).filter((x) => x && !c.includes(x)).join(' '); },
      toggle: (c, on) => { const has = self.classList.contains(c); const want = on === undefined ? !has : !!on; if (want && !has) { self.classList.add(c); } if (!want && has) { self.classList.remove(c); } return want; },
      contains: (c) => self.className.split(/\s+/).includes(c),
    };
    this.className = '';
    this.disabled = false;
  }
  get children() { return this.childNodes.filter((n) => n.nodeType === 1); }
  get textContent() { return this.childNodes.map((n) => n.textContent).join(''); }
  set textContent(t) { this.childNodes.forEach((n) => { n.parentNode = null; }); this.childNodes = []; if (t !== '' && t !== null && t !== undefined) { this.appendChild(new FakeText(this.ownerDocument, t)); } }
  set innerHTML(v) { throw new Error('innerHTML is a markup sink'); }
  appendChild(n) { if (n.parentNode) { n.parentNode.childNodes = n.parentNode.childNodes.filter((x) => x !== n); } n.parentNode = this; this.childNodes.push(n); return n; }
  append(...ns) { ns.forEach((n) => this.appendChild(typeof n === 'string' ? new FakeText(this.ownerDocument, n) : n)); }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'class') { this.className = String(v); } }
  getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; }
  hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k); }
  removeAttribute(k) { delete this.attrs[k]; }
  get attributes() { return Object.keys(this.attrs); }
  addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); }
  removeEventListener(t, fn) { this.listeners[t] = (this.listeners[t] || []).filter((f) => f !== fn); }
  dispatchEvent(e) { e.target = e.target || this; for (let n = this; n; n = e.bubbles ? n.parentNode : null) { (n.listeners && n.listeners[e.type] || []).slice().forEach((f) => f(e)); } return !e.defaultPrevented; }
  contains(n) { for (let x = n; x; x = x.parentNode) { if (x === this) { return true; } } return false; }
  focus() { this.ownerDocument.activeElement = this; }
  click() { if (!this.disabled) { this.dispatchEvent(new FakeEvent('click', { bubbles: true })); } }
  walk(out = []) { this.children.forEach((c) => { out.push(c); c.walk(out); }); return out; }
  all(pred) { return this.walk().filter(pred); }
  byClass(c) { return this.all((n) => n.classList.contains(c)); }
  querySelector() { return null; }
}
Object.defineProperty(FakeEl.prototype, 'disabled', { get() { return !!this._off; }, set(v) { this._off = !!v; if (v) { this.attrs.disabled = ''; } else { delete this.attrs.disabled; } } });

function fakePage() {
  const frames = [], timers = [];
  let clock = 0;
  const win = {
    CustomEvent: FakeCustomEvent, Event: FakeEvent,
    requestAnimationFrame: (fn) => { frames.push(fn); return frames.length; }, cancelAnimationFrame: (i) => { frames[i - 1] = null; },
    setTimeout: (fn, ms) => { timers.push({ fn, at: clock + ms }); return timers.length; }, clearTimeout: (i) => { if (timers[i - 1]) { timers[i - 1].fn = null; } },
    performance: { now: () => clock },
  };
  const doc = { defaultView: win, activeElement: null, createElement: (t) => new FakeEl(doc, t), createTextNode: (t) => new FakeText(doc, t) };
  doc.body = new FakeEl(doc, 'body');
  doc.contains = (n) => doc.body.contains(n);
  win.document = doc;
  const page = {
    win, doc,
    frame() { const fs = frames.splice(0); fs.forEach((f) => f && f()); return fs.filter(Boolean).length; },
    advance(ms) { clock += ms; let n = 0; timers.filter((t) => t.fn && t.at <= clock).forEach((t) => { const f = t.fn; t.fn = null; f(); n++; }); return n; },
    host() { const h = new FakeEl(doc, 'div'); doc.body.appendChild(h); return h; },
  };
  return page;
}

const listen = (host, names) => { const got = []; names.forEach((n) => host.addEventListener('drishti:' + n, (e) => got.push([n, e.detail]))); return got; };
const text = (el) => el.textContent;

// ---- the model -----------------------------------------------------------------------------------------------------------------------
test('a run row is kept to its shape: text, checked numbers, percent within 0..100, last within 1..50', () => {
  const r = R.normalizeRun({ id: 7, state: ' running ', step: '2', of: 5, percent: 140, words: { html: '<b>' }, by: 'ana', result: { n: 1 } });
  assert.deepEqual(r, { id: '7', state: 'running', step: 2, of: 5, percent: 100, words: '', started: '', ended: '', by: 'ana', result: { n: 1 } });
  assert.equal(R.normalizeRun({ percent: '' }).percent, null);
  assert.equal(R.normalizeRuns(Array.from({ length: 80 }, (_, i) => ({ id: i }))).length, 50);
  assert.equal(R.normalizeRuns([{ id: 1 }, { id: 2 }], 0).length, 1);
  assert.equal(R.stepWords(Array.from({ length: 15 }, (_, i) => 'S' + i)).length, 12);
  assert.equal(R.stepWords([]), null);
});

test('the watch: an end once per run, never for a run already ended when first seen, an unknown word never ends', () => {
  const w = new R.RunWatch();
  assert.deepEqual(w.update([{ id: 'a', state: 'running' }, { id: 'old', state: 'done' }]), []);
  assert.deepEqual(w.update([{ id: 'a', state: 'running' }, { id: 'old', state: 'done' }]).length, 0);
  const e = w.update([{ id: 'a', state: 'failed' }, { id: 'old', state: 'done' }]);
  assert.deepEqual(e.map((x) => [x.state, x.run.id]), [['failed', 'a']]);
  assert.deepEqual(w.update([{ id: 'a', state: 'failed' }]), []);
  assert.deepEqual(w.update([{ id: 'a', state: 'done' }]), []);          // a second end word for the same run raises nothing
  assert.deepEqual(w.update([{ id: 'b', state: 'paused' }]), []);
  assert.deepEqual(w.update([{ id: 'b', state: 'archived' }]), []);
  assert.deepEqual(w.update([{ id: 'b', state: 'cancelled' }]).map((x) => x.state), ['cancelled']);
});

test('the pacer: frames by default, every ms when given, one pending paint at a time', () => {
  const p = fakePage();
  let n = 0;
  const f = new R.Pacer(p.win, 0, () => n++);
  f.request(); f.request(); f.request();
  assert.equal(p.frame(), 1); assert.equal(n, 1);
  const e = new R.Pacer(p.win, 250, () => n++);
  e.request(); p.advance(0); assert.equal(n, 2);                         // the first paint is at once
  e.request(); e.request(); p.advance(100); assert.equal(n, 2);
  p.advance(150); assert.equal(n, 3);                                     // then no sooner than 250 ms after the last
  e.request(); e.cancel(); p.advance(1000); assert.equal(n, 3);
});

test('notice fields are typed text; an object is empty; a calendar date stays as written', () => {
  assert.equal(R.fieldText(true, 'boolean', { yes: 'Ja' }), 'Ja');
  assert.equal(R.fieldText(1234567.5, 'integer', { locale: 'en-US' }), '1,234,568');
  assert.equal(R.fieldText('12.5', 'number', { locale: 'en-US' }), '12.5');
  assert.equal(R.fieldText('2026-12-30', 'date'), '2026-12-30');
  assert.equal(R.fieldText({ a: 1 }, 'text'), '');
  assert.equal(R.fieldText('<img src=x>', 'mystery'), '<img src=x>');
  assert.deepEqual(R.timeText('not a time'), { iso: '', text: 'not a time' });
  assert.equal(R.timeText('2026-12-30T10:00:00Z').iso, '2026-12-30T10:00:00.000Z');
  const n = R.noticeRow({ id: 'N1', title: 'Wait', kind: 'approvals.waiting', unread: true, fields: { amount: 5, title: 'x', secret: 's' } },
    { keyField: 'id', kinds: { 'approvals.waiting': { title: 'Approval waiting', fields: [{ id: 'amount', label: 'Amount', type: 'integer' }, { id: 'title', label: 'T' }] } } });
  assert.equal(n.key, 'N1'); assert.equal(n.kindTitle, 'Approval waiting'); assert.equal(n.unread, true);
  assert.deepEqual(n.fields.map((f) => [f.id, f.label]), [['amount', 'Amount']]);          // undeclared and reserved names are not drawn
  assert.equal(R.noticeRow({ kind: 'toString' }, { kinds: {} }).kindTitle, 'toString');    // no prototype lookups
});

// ---- <drishti-progress> ----------------------------------------------------------------------------------------------------------------
test('progress: the newest run as a bar with its value, earlier runs as a list, unknown states as their text', () => {
  const p = fakePage(), host = p.host();
  const c = new Progress(host, { label: 'Load', rows: [{ id: 'r3', state: 'running', step: 2, of: 3, percent: 40, words: 'Checking rows' },
    { id: 'r2', state: 'paused-by-ops', words: 'Held' }, { id: 'r1', state: 'done', by: 'ana', ended: '2026-12-30T09:00:00Z' }] });
  assert.equal(host.getAttribute('role'), 'group'); assert.equal(host.getAttribute('aria-label'), 'Load');
  const bar = host.all((n) => n.getAttribute('role') === 'progressbar')[0];
  assert.equal(bar.getAttribute('aria-valuenow'), '40');
  assert.match(bar.getAttribute('aria-valuetext'), /Running.*Step 2 of 3.*40 %.*Checking rows/);
  assert.equal(host.byClass('di-runs-fill')[0].style.props['--di-pct'], '40%');
  const earlier = host.all((n) => n.tagName === 'UL')[0];
  assert.equal(earlier.getAttribute('aria-label'), 'Earlier runs');
  assert.deepEqual(earlier.children.map((li) => li.byClass('di-runs-state')[0].textContent), ['paused-by-ops', 'Done']);
  assert.equal(earlier.children[0].dataset.state, 'other');
  assert.ok(text(earlier).includes('by ana'));
  assert.equal(earlier.all((n) => n.tagName === 'TIME')[0].getAttribute('datetime'), '2026-12-30T09:00:00.000Z');
  c.destroy();
});

test('progress: no percent is an indeterminate bar; steps draw the host words with the current one marked', () => {
  const p = fakePage(), host = p.host();
  new Progress(host, { rows: [{ id: 'a', state: 'queued' }], states: { queued: 'In the queue' } });
  const bar = host.all((n) => n.getAttribute('role') === 'progressbar')[0];
  assert.equal(bar.hasAttribute('aria-valuenow'), false);
  assert.ok(bar.classList.contains('di-runs-indeterminate'));
  assert.equal(host.byClass('di-runs-state')[0].textContent, 'In the queue');
  const h2 = p.host();
  new Progress(h2, { steps: ['Read', 'Check', 'Write'], rows: [{ id: 'a', state: 'running', step: 2, of: 3, words: 'row 5,000' }] });
  const items = h2.all((n) => n.tagName === 'LI');
  assert.deepEqual(items.map((li) => li.byClass('di-runs-stepword')[0].textContent), ['Read', 'Check', 'Write']);
  assert.deepEqual(items.map((li) => li.getAttribute('aria-current')), [null, 'step', null]);
  assert.ok(text(items[0]).includes('done'));
  assert.equal(h2.all((n) => n.getAttribute('role') === 'progressbar').length, 0);
});

test('progress: done / failed / cancelled once per run, decided when rows arrive even if the paint is capped', () => {
  const p = fakePage(), host = p.host();
  const c = new Progress(host, { rows: [{ id: 'a', state: 'running' }, { id: 'old', state: 'failed' }] });
  const got = listen(host, ['done', 'failed', 'cancelled']);
  c.setRows([{ id: 'a', state: 'running', percent: 90 }, { id: 'old', state: 'failed' }]);
  c.setRows([{ id: 'a', state: 'done', words: 'Loaded 10 rows', result: { rows: 10 } }, { id: 'old', state: 'failed' }]);
  c.setRows([{ id: 'b', state: 'running' }, { id: 'a', state: 'done' }]);
  assert.deepEqual(got.map(([n, d]) => [n, d.run.id, d.run.words]), [['done', 'a', 'Loaded 10 rows']]);   // before any paint
  assert.deepEqual(got[0][1].run.result, { rows: 10 });
  assert.equal(p.frame(), 1);                                                                        // three updates, one paint
  assert.equal(host.byClass('di-runs-now')[0].dataset.state, 'running');                             // the newest rows drawn
  c.setRows([{ id: 'b', state: 'cancelled' }, { id: 'a', state: 'done' }]);
  c.setRows([{ id: 'b', state: 'cancelled' }, { id: 'a', state: 'done' }]);
  assert.deepEqual(got.map(([n]) => n), ['done', 'cancelled']);
  const late = p.host(), seen = listen(late, ['done', 'failed', 'cancelled']);
  const c2 = new Progress(late, {});
  c2.setRows([{ id: 'z', state: 'done' }]);
  c2.setRows([{ id: 'z', state: 'done' }]);
  assert.deepEqual(seen, []);                                                                         // ended when first seen
});

test('progress: Cancel only raises cancel {id}; the run is not drawn as cancelled until a row says so', () => {
  const p = fakePage(), host = p.host();
  const c = new Progress(host, { cancel: true, rows: [{ id: 'a', state: 'running', percent: 10 }] });
  const got = listen(host, ['cancel', 'cancelled']);
  const btn = host.byClass('di-runs-cancel')[0];
  assert.equal(btn.tagName, 'BUTTON'); assert.equal(btn.getAttribute('type'), 'button'); assert.equal(btn.textContent, 'Cancel');
  btn.focus(); btn.click(); btn.click();
  assert.deepEqual(got, [['cancel', { id: 'a' }]]);
  const again = host.byClass('di-runs-cancel')[0];
  assert.equal(again.textContent, 'Cancel asked'); assert.equal(again.disabled, true);
  assert.equal(host.byClass('di-runs-now')[0].dataset.state, 'running');
  assert.equal(p.doc.activeElement, again);                                                           // the repaint kept the reader on it
  c.setRows([{ id: 'a', state: 'running', percent: 12 }]); p.frame();
  assert.equal(host.byClass('di-runs-cancel')[0].textContent, 'Cancel asked');
  c.setRows([{ id: 'a', state: 'cancelled' }]); p.frame();
  assert.deepEqual(got.map(([n]) => n), ['cancel', 'cancelled']);
  assert.equal(host.byClass('di-runs-cancel').length, 0);
  const h2 = p.host();
  new Progress(h2, { rows: [{ id: 'a', state: 'running' }] });
  assert.equal(h2.byClass('di-runs-cancel').length, 0);                                                // not offered unless cancel: true
});

test('progress: text only (markup stays text), every option given as data; an every cap paints no sooner than asked', () => {
  const p = fakePage(), host = p.host();
  const c = new Progress(host, { every: 500, rows: [{ id: 'a', state: '<img src=x onerror=1>', words: '<script>x</script>' }] });
  assert.ok(text(host).includes('<img src=x onerror=1>'));
  assert.ok(text(host).includes('<script>x</script>'));
  assert.equal(host.all((n) => n.tagName === 'IMG' || n.tagName === 'SCRIPT').length, 0);
  c.setRows([{ id: 'a', state: 'running', percent: 1 }]); p.advance(0);
  c.setRows([{ id: 'a', state: 'running', percent: 2 }]); c.setRows([{ id: 'a', state: 'running', percent: 3 }]);
  p.advance(200); assert.equal(host.byClass('di-runs-fill')[0].style.props['--di-pct'], '1%');
  p.advance(300); assert.equal(host.byClass('di-runs-fill')[0].style.props['--di-pct'], '3%');
  assert.equal(p.frame(), 0);
  assert.deepEqual(c.getValue(), [{ id: 'a', state: 'running', percent: 3 }]);
  const empty = p.host(); new Progress(empty, { empty: 'Nothing has run' });
  assert.equal(text(empty), 'Nothing has run');
});

// ---- <drishti-notice-list> -------------------------------------------------------------------------------------------------------------
const KINDS = { 'approvals.waiting': { title: 'Approval waiting', fields: [{ id: 'amount', label: 'Amount', type: 'integer' }, { id: 'urgent', label: 'Urgent', type: 'boolean' }] } };
const ROWS = () => [
  { key: 'n1', title: 'Limit raise for Rates', at: '2026-12-30T08:00:00Z', kind: 'approvals.waiting', unread: true, fields: { amount: 5000000, urgent: true } },
  { key: 'n2', title: 'Night load failed', at: '2026-12-30T03:00:00Z', kind: 'loads.failed', unread: false, load: 'EOD' },
  { key: 'n3', title: '<b>bold</b>', kind: 'approvals.waiting', unread: true },
];

test('notices: title, time, kind, typed fields and the unread mark, as text, in a labelled list', () => {
  const p = fakePage(), host = p.host();
  new NoticeList(host, { label: 'Inbox', kinds: KINDS, rows: ROWS() });
  const ul = host.all((n) => n.tagName === 'UL')[0];
  assert.equal(ul.getAttribute('aria-label'), 'Inbox');
  const [a, b, c] = ul.children;
  assert.ok(a.classList.contains('di-notice-unread')); assert.equal(b.dataset.unread, 'false');
  const open = a.byClass('di-notice-open')[0];
  assert.equal(open.tagName, 'BUTTON'); assert.equal(open.textContent, 'Unread: Limit raise for Rates');
  assert.equal(a.byClass('di-notice-dot')[0].getAttribute('aria-hidden'), 'true');
  const meta = a.byClass('di-notice-meta')[0];
  assert.equal(open.getAttribute('aria-describedby'), meta.getAttribute('id'));
  assert.equal(a.byClass('di-notice-kind')[0].textContent, 'Approval waiting');
  assert.equal(a.all((n) => n.tagName === 'TIME')[0].getAttribute('datetime'), '2026-12-30T08:00:00.000Z');
  assert.deepEqual(a.all((n) => n.tagName === 'DT').map(text), ['Amount', 'Urgent']);
  assert.equal(a.all((n) => n.tagName === 'DD')[1].textContent, 'Yes');
  assert.equal(b.byClass('di-notice-kind')[0].textContent, 'loads.failed');              // an unknown kind: its name, no fields
  assert.equal(b.all((n) => n.tagName === 'DL').length, 0);
  assert.equal(b.byClass('di-notice-mark').length, 0);
  assert.equal(a.byClass('di-notice-mark')[0].getAttribute('aria-label'), 'Mark read: Limit raise for Rates');
  assert.ok(text(c).includes('<b>bold</b>')); assert.equal(c.all((n) => n.tagName === 'B').length, 0);
});

test('notices: open and mark raise the key alone; nothing is marked read until the rows say so', () => {
  const p = fakePage(), host = p.host();
  const c = new NoticeList(host, { kinds: KINDS, rows: ROWS() });
  const got = listen(host, ['open', 'mark']);
  const row = () => host.all((n) => n.tagName === 'UL')[0].children[0];
  row().byClass('di-notice-open')[0].click();
  row().byClass('di-notice-mark')[0].click();
  assert.deepEqual(got, [['open', { key: 'n1' }], ['mark', { key: 'n1' }]]);
  assert.deepEqual(Object.keys(got[0][1]), ['key']);
  assert.equal(row().dataset.unread, 'true');                                             // the host's mark-read answers through the rows
  const rows = ROWS(); rows[0].unread = false;
  c.setRows(rows); p.frame();
  assert.equal(row().dataset.unread, 'false');
  assert.equal(row().byClass('di-notice-mark').length, 0);
});

test('notices: one Tab stop, arrows / Home / End move between notices, focus kept by key across a repaint, never taken from outside', () => {
  const p = fakePage(), host = p.host();
  const c = new NoticeList(host, { kinds: KINDS, rows: ROWS() });
  const opens = () => host.byClass('di-notice-open'), marks = () => host.byClass('di-notice-mark');
  assert.deepEqual(opens().map((b) => b.getAttribute('tabindex')), ['0', '-1', '-1']);
  assert.deepEqual(marks().map((b) => b.getAttribute('tabindex')), ['0', '-1']);
  const key = (el, k) => { const e = new FakeEvent('keydown', { key: k, bubbles: true }); el.dispatchEvent(e); return e.defaultPrevented; };
  opens()[0].focus();
  assert.equal(key(opens()[0], 'ArrowDown'), true);
  assert.equal(p.doc.activeElement, opens()[1]);
  assert.deepEqual(opens().map((b) => b.getAttribute('tabindex')), ['-1', '0', '-1']);
  key(opens()[1], 'End'); assert.equal(p.doc.activeElement, opens()[2]);
  key(marks()[1], 'Home'); assert.equal(p.doc.activeElement, opens()[0]);                // from a Mark read too
  key(opens()[0], 'ArrowUp'); assert.equal(p.doc.activeElement, opens()[0]);
  assert.equal(key(opens()[0], 'Enter'), false);                                          // Enter and Space are the button's own
  marks()[0].focus();
  c.setRows([{ key: 'n0', title: 'New', unread: true }, ...ROWS()]); p.frame();             // a new notice on top: the reader stays on n1's Mark read
  assert.equal(p.doc.activeElement, marks()[1]);
  assert.equal(p.doc.activeElement.getAttribute('tabindex'), '0');
  const outside = p.host(); outside.focus();
  c.setRows(ROWS().slice(1)); p.frame();
  assert.equal(p.doc.activeElement, outside);                                             // focus outside the list is never touched
  c.setRows([]); p.frame();
  assert.equal(text(host), 'No notices');
});

test('notices: the redraw cap draws the newest rows once per frame', () => {
  const p = fakePage(), host = p.host();
  const c = new NoticeList(host, { rows: [] });
  for (let i = 1; i <= 20; i++) { c.setRows(Array.from({ length: i }, (_, j) => ({ key: 'k' + j, title: 'T' + j }))); }
  assert.equal(p.frame(), 1);
  assert.equal(host.byClass('di-notice').length, 20);
  assert.equal(p.frame(), 0);
});
