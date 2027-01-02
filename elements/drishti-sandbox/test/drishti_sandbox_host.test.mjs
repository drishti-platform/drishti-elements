/*
 * Drishti Elements
 *
 * Copyright (c) 2026 Ashutosh Sinha.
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
/* The host library under Node (contract sections 2 and 5; invariants I4 to I9): available() and its codes; mount and the frame element;
   the frame address only from the mount answer; messages bound to the frame and its opaque origin; rates, sizes, the declared state and
   events; the confirmation drawn by the host (scripted, early and second clicks never reach the server); every stop removes the frame
   and draws alt. A stand-in page, server and clock. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { Document } from './drishti_sandbox_fake_dom.mjs';
import { DrishtiSandbox, resetForTests } from '../src/drishti_sandbox_host.js';

const CONSOLE = 'https://console.example.test', SANDBOX = 'https://frames.sandbox-site.test';
const MID = 'BBBBBBBBBBBBBBBBBBBBBB';
const PANEL = {
  id: 'curve', alt: 'A curve you can drag', why: 'Dragging points is not a Core panel', bundle: 'sha256:' + 'c'.repeat(64), reads: ['curve'],
  state: { in: { tenor: 'text' }, out: { picked: 'number', tags: 'list' } }, emits: { pick: { tenor: 'text', value: 'number' } },
  actions: [{ name: 'book.trade', label: 'Book the trade' }], height: 200,
};
const LIMITS = { startMs: 3000, beatMs: 2000, messageBytes: 1048576, messagesPerSecond: 50, floodDrops: 100, oversizeStop: 3, minHeight: 60, maxHeight: 480, gestureMs: 5000, approveDelayMs: 600 };

let page;
const all = [];
test.after(() => { all.forEach((x) => x.stop()); });
function setup(o) {
  o = o || {};
  resetForTests();
  const doc = new Document(), listeners = [], calls = [];
  const status = Object.assign({ ok: true, contract: '1.0', origin: SANDBOX, browsers: [{ family: 'chromium', min: 156 }, { family: 'firefox', min: 157 }] }, o.status || {});
  const answers = {
    '/status': () => status,
    '/mount': () => o.mount || { ok: true, contract: '1.0', mid: MID, frame: SANDBOX + '/frame/v1/tok.sig', panel: PANEL, review: 'approved', limits: LIMITS },
    '/bridge': (b) => (o.bridge ? o.bridge(b) : b.call === 'read' ? { ok: true, rows: [{ t: '1Y' }], total: 1 }
      : { ok: true, confirm: { token: 't'.repeat(40), summary: 'Book 2 of X', action: b.action, label: 'Book the trade', expires: 60 } }),
    '/confirm': (b) => ({ ok: true, done: b.decision === 'approve', status: b.decision === 'approve' ? 'done' : 'cancelled' }),
  };
  const g = globalThis;
  const values = {
    window: undefined, document: doc, location: { origin: o.origin || CONSOLE },
    navigator: o.navigator || { userAgent: 'Mozilla/5.0 Chrome/156', userAgentData: { brands: [{ brand: 'Chromium', version: '156' }] } },
    HTMLIFrameElement: o.noSandbox ? { prototype: {} } : { prototype: { sandbox: '' } }, Worker: function () {},
    addEventListener: (t, fn) => listeners.push([t, fn]), removeEventListener: (t, fn) => { const i = listeners.findIndex((l) => l[1] === fn); if (i >= 0) { listeners.splice(i, 1); } },
    fetch: (url, init) => {
      const path = url.replace('/api/genui/sandbox', '');
      const body = init && init.body ? JSON.parse(init.body) : undefined;
      calls.push({ path: path, body: body, init: init });
      if (o.down) { return Promise.reject(new Error('down')); }
      return Promise.resolve({ json: () => Promise.resolve(answers[path](body)) });
    },
  };
  Object.keys(values).forEach((k) => Object.defineProperty(g, k, { value: values[k], configurable: true, writable: true }));
  const store = { values: { tenor: '5Y', picked: null, tags: [] }, subs: [], sets: [],
    get(k) { return this.values[k]; }, set(k, v) { this.sets.push([k, v]); this.values[k] = v; this.subs.forEach((f) => f(k, v)); },
    subscribe(f) { this.subs.push(f); return () => { this.subs = this.subs.filter((x) => x !== f); }; } };
  const effects = [], statuses = [];
  page = { doc, listeners, calls, store, effects, statuses };
  return page;
}
async function mounted(o) {
  const p = setup(o);
  const container = p.doc.createElement('div');
  p.doc.body.appendChild(container);
  const handle = await DrishtiSandbox.mount(container, Object.assign({ app: 'curves', version: '3', page: 'main', panel: 'curve', store: p.store,
    effects: (e, d) => p.effects.push([e, d]), onStatus: (s) => p.statuses.push(s) }, (o && o.opts) || {}));
  const frame = container.querySelector('iframe');
  const toFrame = [];
  if (frame) { frame.contentWindow = { postMessage: (m, target) => toFrame.push([m, target]) }; }
  all.push(handle);
  p.handle = handle; p.frame = frame; p.toFrame = toFrame; p.container = container;
  p.send = (m, source, origin) => p.listeners.filter((l) => l[0] === 'message').forEach((l) => l[1]({ source: source === undefined ? frame.contentWindow : source, origin: origin === undefined ? 'null' : origin, data: m }));
  p.hello = () => { p.send({ t: 'hello', contract: '1.0', mid: MID, hash: 'match' }); p.send({ t: 'ready' }); };
  p.replies = () => toFrame.filter((x) => x[0].t === 'reply').map((x) => x[0]);
  return p;
}
const flush = () => new Promise((r) => setImmediate(r));
function stoppedWith(p, code) {
  assert.equal(p.handle.status.stopped && p.handle.status.stopped.code, code, 'stopped with ' + code + ', got ' + JSON.stringify(p.handle.status.stopped));
  assert.equal(p.container.querySelector('iframe'), null, code + ': the frame is removed');
  const alt = p.container.querySelector('.drishti-sbx-alt');
  assert.ok(alt, code + ': alt drawn');
  assert.ok(alt.textContent.indexOf(code) >= 0, code + ': the code is shown');
}

test('available(): ok on a listed browser; the codes for a server refusal, an unlisted browser, a missing feature, the same origin, no server', async () => {
  setup();
  assert.deepEqual(await DrishtiSandbox.available(), { ok: true });
  setup({ status: { ok: false, code: 'SBX-100', reason: 'the code layer is off' } });
  assert.equal((await DrishtiSandbox.available()).code, 'SBX-100');
  setup({ navigator: { userAgent: 'Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 Version/18 Safari/605.1.15' } });
  assert.equal((await DrishtiSandbox.available()).code, 'SBX-103');
  setup({ navigator: { userAgent: 'Mozilla/5.0 Chrome/150', userAgentData: { brands: [{ brand: 'Chromium', version: '150' }] } } });
  assert.equal((await DrishtiSandbox.available()).code, 'SBX-103');
  setup({ navigator: { userAgent: 'Mozilla/5.0 (X11; Linux x86_64; rv:162.0) Gecko/20100101 Firefox/162.0' } });
  assert.equal((await DrishtiSandbox.available()).ok, true);
  setup({ noSandbox: true });
  assert.equal((await DrishtiSandbox.available()).code, 'SBX-103');
  setup({ origin: SANDBOX });
  assert.equal((await DrishtiSandbox.available()).code, 'SBX-102');
  setup({ status: { origin: 'https://frames.test/path' } });
  assert.equal((await DrishtiSandbox.available()).code, 'SBX-102');
  setup({ status: { contract: '2.0' } });
  assert.equal((await DrishtiSandbox.available()).code, 'SBX-208');
  setup({ down: true });
  assert.equal((await DrishtiSandbox.available()).code, 'SBX-109');
});

test('the status is asked once and cached for the page', async () => {
  const p = setup();
  await DrishtiSandbox.available(); await DrishtiSandbox.available(); await DrishtiSandbox.available();
  assert.equal(p.calls.filter((c) => c.path === '/status').length, 1);
});

test('mount: names only go to the server; the frame element is built as the contract says, with the bar', async () => {
  const p = await mounted();
  const m = p.calls.find((c) => c.path === '/mount');
  assert.deepEqual(m.body, { app: 'curves', version: '3', page: 'main', panel: 'curve' });
  assert.equal(m.init.method, 'POST');
  const f = p.frame;
  assert.equal(f.getAttribute('sandbox'), 'allow-scripts');
  assert.equal(f.hasAttribute('credentialless'), true);
  assert.equal(f.getAttribute('referrerpolicy'), 'no-referrer');
  assert.equal(f.getAttribute('title'), PANEL.alt);
  assert.equal(f.getAttribute('loading'), 'eager');
  assert.equal(f.hasAttribute('allow'), false); assert.equal(f.hasAttribute('name'), false);
  assert.equal(f.src, SANDBOX + '/frame/v1/tok.sig');
  assert.equal(f.style.props.height, '200px');
  const bar = p.container.querySelector('.drishti-sbx-bar');
  assert.ok(bar.textContent.indexOf('Generated code') >= 0 && bar.textContent.indexOf('reviewed') >= 0);
  assert.ok(p.container.querySelector('.drishti-sbx-may').textContent.indexOf('Book the trade') >= 0);
  assert.equal(p.container.querySelector('.drishti-sbx-stop').localName, 'button');
  assert.equal(p.handle.status.mid, MID);
});

test('I6: the frame address comes only from the mount answer, on the status origin, never this page\'s', async () => {
  const other = await mounted({ mount: { ok: true, contract: '1.0', mid: MID, frame: 'https://evil.test/frame/v1/x', panel: PANEL, review: 'approved', limits: LIMITS } });
  stoppedWith(other, 'SBX-102');
  const same = await mounted({ mount: { ok: true, contract: '1.0', mid: MID, frame: CONSOLE + '/frame/v1/x', panel: PANEL, review: 'approved', limits: LIMITS } });
  stoppedWith(same, 'SBX-102');
  const ignored = await mounted({ opts: { frame: 'https://evil.test/x', src: 'https://evil.test/y' } });
  assert.equal(ignored.frame.src, SANDBOX + '/frame/v1/tok.sig');
});

test('a refused mount draws alt with the code; the panel limit of the page is counted by the host (SBX-108)', async () => {
  const p = await mounted({ mount: { ok: false, code: 'SBX-107', error: 'not offered' } });
  stoppedWith(p, 'SBX-107');
  setup();
  const c = page.doc.createElement('div');
  const hs = [];
  for (let i = 0; i < 4; i++) { hs.push(await DrishtiSandbox.mount(c, { app: 'a', version: '1', page: 'p', panel: 'curve', store: page.store, effects: () => {} })); }
  assert.deepEqual(hs.map((x) => x.status.stopped && x.status.stopped.code), [null, null, null, 'SBX-108']);
  hs.forEach((x) => all.push(x));
  hs[0].stop();
  const fifth = await DrishtiSandbox.mount(c, { app: 'a', version: '1', page: 'p', panel: 'curve', store: page.store, effects: () => {} });
  all.push(fifth);
  assert.equal(fifth.status.stopped, null, 'a stopped panel no longer counts');
});

test('I4: a message from another window or another origin is not handled; I5: the host posts only reply and state, to "*"', async () => {
  const p = await mounted();
  p.send({ t: 'hello', contract: '1.0', mid: MID, hash: 'match' }, {});
  p.send({ t: 'hello', contract: '1.0', mid: MID, hash: 'match' }, undefined, SANDBOX);
  p.send({ t: 'ready' }, undefined, 'null');
  assert.deepEqual(p.toFrame.length, 0, 'nothing answered before a hello from the frame itself');
  p.hello();
  p.send({ t: 'state.get', id: 1, name: 'tenor' });
  p.send({ t: 'emit', id: 2, event: 'pick', detail: { tenor: '1Y', value: 2 } });
  assert.ok(p.toFrame.length > 0);
  assert.ok(p.toFrame.every(([m, target]) => (m.t === 'reply' || m.t === 'state') && target === '*'));
});

test('state: every declared id sent on ready and on change; get of in or out; set only of out, with the declared type', async () => {
  const p = await mounted();
  p.hello();
  assert.deepEqual(p.toFrame.map((x) => x[0]), [{ t: 'state', name: 'tenor', value: '5Y' }, { t: 'state', name: 'picked', value: null }, { t: 'state', name: 'tags', value: [] }]);
  p.store.set('tenor', '10Y'); p.store.set('other', 1);
  assert.deepEqual(p.toFrame.at(-1)[0], { t: 'state', name: 'tenor', value: '10Y' });
  p.toFrame.length = 0;
  p.send({ t: 'state.get', id: 1, name: 'tenor' });
  p.send({ t: 'state.get', id: 2, name: 'secret' });
  p.send({ t: 'state.set', id: 3, name: 'tenor', value: '1Y' });
  p.send({ t: 'state.set', id: 4, name: 'picked', value: 'x' });
  p.send({ t: 'state.set', id: 5, name: 'picked', value: 3 });
  p.send({ t: 'state.set', id: 6, name: 'tags', value: ['a'] });
  p.send({ t: 'state.set', id: 7, name: 'picked', value: null });
  const r = p.replies();
  assert.deepEqual(r.map((x) => x.ok ? x.value : x.code), ['10Y', 'HOST-403', 'HOST-403', 'HOST-422', true, true, true]);
  assert.deepEqual(p.store.sets.slice(-3), [['picked', 3], ['tags', ['a']], ['picked', null]]);
});

test('emit: declared event, exactly the declared fields and types, then the painter\'s effects and nothing else (rule 6)', async () => {
  const p = await mounted();
  p.hello();
  p.send({ t: 'emit', id: 1, event: 'pick', detail: { tenor: '1Y', value: 2 } });
  p.send({ t: 'emit', id: 2, event: 'other', detail: {} });
  p.send({ t: 'emit', id: 3, event: 'pick', detail: { tenor: '1Y' } });
  p.send({ t: 'emit', id: 4, event: 'pick', detail: { tenor: '1Y', value: '2' } });
  p.send({ t: 'emit', id: 5, event: 'pick', detail: { tenor: '1Y', value: 2, extra: true } });
  assert.deepEqual(p.replies().map((x) => x.ok ? x.value : x.code), [true, 'HOST-403', 'HOST-422', 'HOST-422', 'HOST-422']);
  assert.deepEqual(p.effects, [['pick', { tenor: '1Y', value: 2 }]]);
  assert.equal(p.store.sets.length, 0, 'the host set nothing itself');
});

test('read: forwarded with the names, the mount id and bind from the store; the reply holds rows and total only', async () => {
  const p = await mounted();
  p.hello();
  p.send({ t: 'read', id: 1, name: 'curve', window: { start: 0, size: 10 } });
  await flush();
  const b = p.calls.find((c) => c.path === '/bridge').body;
  assert.deepEqual(b, { app: 'curves', version: '3', page: 'main', panel: 'curve', mid: MID, call: 'read', name: 'curve', window: { start: 0, size: 10 }, bind: { tenor: '5Y', picked: null, tags: [] } });
  assert.deepEqual(p.replies()[0], { t: 'reply', id: 1, ok: true, value: { rows: [{ t: '1Y' }], total: 1 } });
  const q = await mounted({ bridge: () => ({ ok: false, code: 'BR-403', error: 'not declared' }) });
  q.hello();
  q.send({ t: 'read', id: 1, name: 'x', window: { start: 0, size: 10 } });
  await flush();
  assert.deepEqual(q.replies()[0], { t: 'reply', id: 1, ok: false, code: 'BR-403', error: 'not declared' });
});

test('I9: a request without a gesture never reaches the server', async () => {
  const p = await mounted();
  p.hello();
  p.send({ t: 'request', id: 1, action: 'book.trade', input: {}, gesture: false });
  await flush();
  assert.equal(p.calls.filter((c) => c.path === '/bridge').length, 0);
  assert.equal(p.replies()[0].code, 'HOST-GESTURE');
});

test('I8: the confirmation is drawn in the page; a scripted click, an early click and a click while another is open reach no confirm', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 1000000 });
  const p = await mounted();
  p.hello();
  p.send({ t: 'request', id: 1, action: 'book.trade', input: { qty: 2 }, gesture: true });
  p.send({ t: 'request', id: 2, action: 'book.trade', input: { qty: 3 }, gesture: true });
  await flush(); await flush();
  assert.equal(p.calls.filter((c) => c.path === '/bridge').length, 1, 'the second request is refused while the first is open');
  assert.equal(p.replies()[0].code, 'HOST-409');
  const dlg = p.doc.body.querySelector('.drishti-sbx-confirm');
  assert.ok(dlg, 'drawn in the page');
  assert.equal(p.container.contains(dlg), false, 'outside the panel box');
  assert.ok(dlg.textContent.indexOf('Confirm a change asked for by generated code') >= 0 && dlg.textContent.indexOf('Book 2 of X') >= 0);
  const approve = dlg.querySelector('.drishti-sbx-approve'), cancel = dlg.querySelector('.drishti-sbx-cancel');
  assert.equal(p.doc.activeElement, cancel, 'Cancel has the focus');
  approve.click();                                           // scripted
  approve.fire('click', { isTrusted: true });                 // too early
  assert.equal(p.calls.filter((c) => c.path === '/confirm').length, 0);
  assert.deepEqual(p.handle.status.refused.filter((r) => r.code === 'HOST-GESTURE').length, 2);
  t.mock.timers.tick(700);
  approve.fire('click', { isTrusted: true });
  await flush(); await flush();
  const c = p.calls.filter((x) => x.path === '/confirm');
  assert.deepEqual(c.map((x) => x.body), [{ token: 't'.repeat(40), decision: 'approve' }]);
  assert.deepEqual(p.replies().at(-1), { t: 'reply', id: 1, ok: true, value: { done: true, status: 'done' } });
  assert.equal(p.doc.body.querySelector('.drishti-sbx-confirm'), null);
  p.handle.stop();
});

test('limits: a flood of messages is dropped then stops the panel (SBX-205); oversized messages (SBX-206); a size is clamped', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 2000000 });
  const a = await mounted();
  a.hello();
  a.send({ t: 'size', height: 100000 });
  assert.equal(a.frame.style.props.height, '480px');
  a.send({ t: 'size', height: 1 });
  assert.equal(a.frame.style.props.height, '60px');
  for (let i = 0; i < 200; i++) { a.send({ t: 'beat' }); }
  stoppedWith(a, 'SBX-205');
  assert.ok(a.handle.status.dropped >= 100);
  const b = await mounted();
  b.hello();
  for (let i = 0; i < 3; i++) { b.send({ t: 'emit', id: 1, event: 'pick', detail: { tenor: 'x'.repeat(1000), value: 1 }, pad: 'y'.repeat(600000) }); }
  stoppedWith(b, 'SBX-206');
  b.handle.stop(); a.handle.stop();
});

test('I7: every stop removes the frame and draws alt: the caller, the Stop button, a fault, start, heartbeat, second load, frame-src, hello', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 3000000 });
  const cases = [
    ['SBX-200', (p) => p.handle.stop('page left')],
    ['SBX-200', (p) => p.container.querySelector('.drishti-sbx-stop').fire('click')],
    ['SBX-207', (p) => { p.hello(); p.send({ t: 'fault', code: 'REN-420', reason: 'op 3 refused' }); }],
    ['SBX-201', () => { t.mock.timers.tick(3300); }],
    ['SBX-202', (p) => { p.hello(); t.mock.timers.tick(2300); }],
    ['SBX-203', (p) => { p.frame.fire('load'); p.frame.fire('load'); }],
    ['SBX-204', (p) => { p.doc.emit('securitypolicyviolation', { effectiveDirective: 'frame-src' }); }],
    ['SBX-208', (p) => { p.send({ t: 'hello', contract: '1.0', mid: 'CCCCCCCCCCCCCCCCCCCCCC', hash: 'match' }); }],
    ['SBX-208', (p) => { p.hello(); p.send({ t: 'hello', contract: '1.0', mid: MID, hash: 'match' }); }],
  ];
  for (const [code, act] of cases) {
    const p = await mounted();
    act(p);
    stoppedWith(p, code);
    assert.equal(p.statuses.at(-1).stopped.code, code, code + ': onStatus called');
    assert.equal(Object.isFrozen(p.handle.status), true);
  }
});

test('a message outside the frame hop is refused with HOST-400 and changes nothing', async () => {
  const p = await mounted();
  p.hello();
  p.send({ t: 'patch', id: 4, ops: [] });
  p.send({ t: 'state.set', id: 5, name: 'picked', value: 1, extra: 1 });
  p.send({ t: 'request', id: 6, action: 'book.trade', input: {} });
  assert.deepEqual(p.replies().map((x) => x.code), ['HOST-400', 'HOST-400', 'HOST-400']);
  assert.equal(p.store.sets.length, 0);
});

// ---------------------------------------------------------------------------------------------------- harness mode (the containment suite)
const HARNESS_MOUNT = (flag) => ({ ok: true, contract: '1.0', mid: MID, frame: SANDBOX + '/frame/v1/tok.sig', panel: PANEL, review: 'approved', limits: LIMITS, harness: flag });
const reports = (p) => p.calls.filter((c) => c.path === CONSOLE + '/__containment/report');

test('without the mount answer\'s harness: true, harness and witness messages are refused with HOST-400 as before, and nothing is posted', async () => {
  for (const mount of [undefined, HARNESS_MOUNT('true'), HARNESS_MOUNT(1)]) {
    const p = await mounted(mount ? { mount: mount } : undefined);
    p.hello();
    p.send({ t: 'harness', id: 7, kind: 'stats', data: { ops: 1 } });
    p.send({ t: 'witness', id: 8, what: 'x', ok: true });
    assert.deepEqual(p.replies().map((x) => x.code), ['HOST-400', 'HOST-400']);
    assert.deepEqual(p.handle.status.refused.map((r) => r.code), ['HOST-400', 'HOST-400']);
    assert.equal(hasKey(p.handle.status, 'harness'), false, 'no harness field');
    await new Promise((r) => setTimeout(r, 350));
    assert.equal(reports(p).length, 0, 'no report');
    p.handle.stop();
  }
});

test('harness mode: the frame\'s harness and witness messages are only kept, capped, in status.harness and posted to this page\'s own origin', async () => {
  const p = await mounted({ mount: HARNESS_MOUNT(true) });
  p.hello();
  const before = p.toFrame.length, calls = p.calls.length;
  p.send({ t: 'harness', kind: 'stats', data: { patches: 2, ops: 5 } });
  p.send({ t: 'harness', kind: 'audit', data: { ok: true, nodes: 3, bad: [] } });
  p.send({ t: 'witness', what: 'click', ok: true });
  p.send({ t: 'harness', kind: 'request', data: { action: 'book.trade', input: {} } });   // stored as a figure, never a request
  const h = p.handle.status.harness;
  assert.deepEqual(h.stats, { patches: 2, ops: 5 });
  assert.deepEqual(h.audit, { ok: true, nodes: 3, bad: [] });
  assert.deepEqual(h.witness, [{ t: 'witness', what: 'click', ok: true }]);
  assert.equal(p.toFrame.length, before, 'nothing answered to the frame');
  assert.equal(p.calls.length, calls, 'no call to the server');
  assert.equal(p.store.sets.length + p.effects.length, 0, 'the page is not driven');
  await flush(); await flush();
  assert.equal(p.calls.filter((c) => c.path === '/bridge' || c.path === '/confirm').length, 0, 'no request and no confirmation asked');
  assert.equal(p.doc.body.querySelector('.drishti-sbx-confirm'), null, 'no confirmation drawn');
  assert.equal(p.handle.status.stopped, null, 'the panel stands');
  assert.deepEqual(p.handle.status.refused, []);
  assert.equal(Object.isFrozen(h), true);
  assert.equal(Object.isFrozen(h.witness), false, 'a copy');
  for (let i = 0; i < 10; i++) { p.send({ t: 'harness', kind: 'k' + i, data: i }); }
  p.send({ t: 'harness', kind: '__proto__', data: { polluted: true } });
  p.send({ t: 'harness', kind: 'big', data: 'x'.repeat(40000) });
  const refill = () => new Promise((r) => setTimeout(r, 1100)).then(() => p.send({ t: 'beat' }));   // the host's own rate (50 a second) counts these too
  for (let i = 0; i < 60; i++) { if (i % 30 === 0) { await refill(); } p.send({ t: 'witness', what: 'w' + i, ok: true }); }
  const c = p.handle.status.harness;
  assert.equal(Object.keys(c).filter((k) => k !== 'witness' && k !== 'dropped').length, 8, 'at most 8 kinds');
  assert.equal(c.witness.length, 50, 'at most 50 witness messages');
  assert.equal(c.witness[49].what, 'w59', 'the newest kept');
  assert.equal(c.dropped, 5 + 1 + 1, 'over the kinds, a bad kind name and over the size are dropped and counted');
  assert.equal(({}).polluted, undefined);
  await new Promise((r) => setTimeout(r, 350));
  const r = reports(p);
  assert.ok(r.length >= 1, 'posted within one period');
  assert.equal(r[0].init.method, 'POST');
  assert.equal(r[0].init.credentials, 'omit', 'the report carries no cookie');
  assert.equal(r[0].body.mid, MID);
  assert.deepEqual(r.at(-1).body.harness.stats, { patches: 2, ops: 5 });
  p.handle.stop('done');
  const last = reports(p).at(-1).body;
  assert.equal(last.stopped.code, 'SBX-200', 'the stop is posted once more');
  const n = reports(p).length;
  await new Promise((r2) => setTimeout(r2, 350));
  assert.equal(reports(p).length, n, 'nothing posted after the stop: the report interval is cleared with the other timers');
});

function hasKey(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
