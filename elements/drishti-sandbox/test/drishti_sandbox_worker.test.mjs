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
/* The worker prelude under Node (contract section 3): the drishti object as a bundle sees it, its patches accepted by the real renderer
   (first paint, updates, keyed replacement, removal, a canvas), its calls in the contract's shapes, a slip refused locally (a rejected
   promise, no message), and the layers it adds (frozen name, Trusted Types name claimed, nested workers removed). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { Document } from './drishti_sandbox_fake_dom.mjs';

const require = createRequire(import.meta.url);
const HERE = new URL('..', import.meta.url);
const PRELUDE = readFileSync(new URL('frame/drishti_sandbox_worker.js', HERE), 'utf8');
const F = require('../frame/drishti_sandbox_frame.js');
const V = JSON.parse(readFileSync(new URL('contract/drishti_render-vocabulary-1.json', HERE), 'utf8'));

function worker(bundle) {
  const sent = [], listeners = [], policies = [];
  const self = {
    postMessage: (m) => sent.push(JSON.parse(JSON.stringify(m))), addEventListener: (t, fn) => listeners.push(fn), setInterval: () => 1, setTimeout: setTimeout,
    Worker: function () {}, SharedWorker: function () {}, RTCPeerConnection: function () {},
    trustedTypes: { createPolicy: (name) => { if (policies.indexOf(name) >= 0) { throw new TypeError('taken'); } policies.push(name); return {}; } },
  };
  self.self = self;
  vm.createContext(self);
  vm.runInContext(PRELUDE + '\n;\n' + (bundle || ''), self);
  const doc = new Document(), root = doc.createElement('div');
  doc.body.appendChild(root);
  const R = F.createRenderer(doc, root, F.compile(V), { canvas: () => {}, event: () => {} });
  return {
    self, sent, policies, root, R,
    deliver(m) { listeners.forEach((fn) => fn({ data: m })); },
    applyPatches() {
      const patches = sent.filter((m) => m.t === 'patch');
      sent.splice(0, sent.length, ...sent.filter((m) => m.t !== 'patch'));
      for (const p of patches) {
        assert.equal(F.fromWorker(p, false) !== null, true, 'patch shape');
        for (const op of p.ops) { const r = R.apply(op); assert.equal(r, true, JSON.stringify(op) + ': ' + r); }
      }
      return patches;
    },
  };
}
const tick = () => new Promise((r) => setImmediate(r));

test('the layers: drishti is frozen and fixed, the policy name is claimed first, nested workers and peer connections are gone', () => {
  const w = worker('self.out = [typeof Worker, typeof SharedWorker, typeof RTCPeerConnection, Object.isFrozen(drishti), Object.isFrozen(drishti.state), drishti.contract];'
    + 'try { drishti = 1; } catch (e) {} try { delete self.drishti; } catch (e) {} self.same = typeof drishti.h;'
    + 'try { trustedTypes.createPolicy("drishti-boot", {}); self.claimed = "no"; } catch (e) { self.claimed = "yes"; }');
  assert.deepEqual(Array.from(w.self.out), ['undefined', 'undefined', 'undefined', true, true, '1.0']);
  assert.equal(w.self.same, 'function');
  assert.equal(w.self.claimed, 'yes');
});

test('first paint and updates: every patch is accepted by the renderer; keyed children replaced; removed nodes forgotten', async () => {
  const w = worker(`
    var n = 3, sel = -1;
    function view() {
      var pts = [];
      for (var i = 0; i < n; i++) { pts.push(drishti.h('circle', { key: 'p' + i, cx: i * 10, cy: 5, r: 3, class: i === sel ? 'dr-pt dr-pt-active' : 'dr-pt',
        on: { pointerdown: function () {} }, capture: true })); }
      return drishti.h('div', { class: 'dr-panel', style: { gap: '8px', 'min-height': 40 } },
        drishti.h('h3', null, 'Curve ', n, ' points'),
        drishti.h('svg', { viewBox: '0 0 100 20', width: 100, height: 20 }, pts),
        drishti.h('input', { type: 'range', min: 0, max: 10, value: n, disabled: n > 5, on: { input: function () {} } }),
        drishti.h('canvas', { alt: 'the curve, drawn', width: 200, height: 50, onCanvas: function (c) { self.canvas = c; } }),
        drishti.h('p', null, 'x'.repeat(4500)));
    }
    drishti.render(view());
    self.set = function (k, s) { n = k; sel = s; drishti.render(view()); };
    drishti.ready();`);
  await tick();
  const first = w.applyPatches();
  assert.equal(first.length, 1);
  assert.equal(w.root.firstChild.localName, 'div');
  assert.equal(w.root.firstChild.querySelectorAll('circle').length, 3);
  assert.equal(w.root.firstChild.querySelector('p').childNodes.length, 3, 'a long text is cut into texts of 2 000');
  assert.ok(w.sent.some((m) => m.t === 'ready'));
  w.self.set(6, 1);
  await tick();
  w.applyPatches();
  const svg = w.root.firstChild.querySelector('svg');
  assert.equal(svg.querySelectorAll('circle').length, 6);
  assert.equal(svg.childNodes[1].getAttribute('class'), 'dr-pt dr-pt-active');
  assert.equal(w.root.firstChild.querySelector('input').hasAttribute('disabled'), true);
  w.self.set(2, -1);
  await tick();
  w.applyPatches();
  assert.equal(svg.querySelectorAll('circle').length, 2);
  assert.equal(w.root.firstChild.querySelector('input').hasAttribute('disabled'), false);
  assert.equal(w.R.count() > 0, true);
});

test('an event reaches the handler of its node, and the patch it causes names it as the cause', async () => {
  const w = worker(`
    var count = 0;
    function view() { return drishti.h('button', { class: 'dr-btn', on: { click: function (e) { self.seen = e; count++; drishti.render(view()); } } }, 'n=' + count); }
    drishti.render(view());`);
  await tick();
  w.applyPatches();
  w.deliver({ t: 'event', id: 1, type: 'click', seq: 7, x: 1, y: 2 });
  assert.equal(w.self.seen.seq, 7);
  assert.equal(Object.isFrozen(w.self.seen), true);
  const p = w.applyPatches();
  assert.equal(p[0].cause, 7);
  assert.equal(w.root.firstChild.textContent, 'n=1');
});

test('calls go out in the contract\'s shapes and resolve or reject with the reply; a slip is refused here, with no message', async () => {
  const w = worker(`
    self.r = {};
    drishti.read('curve', { size: 50 }).then(function (v) { self.r.read = v; });
    drishti.state.set('tenor', ['1Y', '2Y']);
    drishti.emit('pick', { tenor: '5Y', value: 1.5 }).catch(function (e) { self.r.emitCode = e.code; });
    drishti.request('book.trade', { qty: 2, f: function () {} });
    drishti.state.onChange(function (k, v) { self.r.state = [k, v]; });
    var slips = [drishti.read('Bad Name'), drishti.read('x', { size: 501 }), drishti.state.set('x', { a: 1 }), drishti.emit('e', { a: {} }),
      drishti.request('nodot', {}), drishti.state.get('1x'), drishti.emit('e', { 'Bad': 1 })];
    Promise.allSettled(slips).then(function (rs) { self.r.slips = rs.map(function (x) { return x.status + ':' + (x.reason && x.reason.code); }); });`);
  await tick();
  const calls = w.sent.filter((m) => m.t !== 'beat');
  assert.deepEqual(calls, [
    { t: 'read', id: 1, name: 'curve', window: { start: 0, size: 50 } },
    { t: 'state.set', id: 2, name: 'tenor', value: ['1Y', '2Y'] },
    { t: 'emit', id: 3, event: 'pick', detail: { tenor: '5Y', value: 1.5 } },
    { t: 'request', id: 4, action: 'book.trade', input: { qty: 2 } },
  ]);
  calls.forEach((m) => assert.notEqual(F.fromWorker(m, false), null, 'the frame accepts ' + m.t));
  w.deliver({ t: 'reply', id: 1, ok: true, value: { rows: [{ a: 1 }], total: 1 } });
  w.deliver({ t: 'reply', id: 3, ok: false, code: 'HOST-403', error: 'not declared' });
  w.deliver({ t: 'state', name: 'tenor', value: '1Y' });
  await tick();
  assert.deepEqual(JSON.parse(JSON.stringify(w.self.r.read)), { rows: [{ a: 1 }], total: 1 });
  assert.equal(w.self.r.emitCode, 'HOST-403');
  assert.deepEqual(Array.from(w.self.r.state), ['tenor', '1Y']);
  assert.deepEqual(Array.from(w.self.r.slips), new Array(7).fill('rejected:REN-400'));
});

test('a canvas the worker draws needs alt (refused in h, before any message); measure and focus use refs', async () => {
  const w = worker(`
    try { drishti.h('canvas', { onCanvas: function () {} }); self.thrown = 'no'; } catch (e) { self.thrown = e.code; }
    drishti.render(drishti.h('div', null, drishti.h('input', { ref: 'field', type: 'text' })));
    drishti.focus('field');
    drishti.measure('nothing').then(function (b) { self.none = b; });`);
  await tick();
  assert.equal(w.self.thrown, 'REN-420');
  const p = w.applyPatches();
  assert.deepEqual(p.flatMap((x) => x.ops).at(-1), ['f', 2]);
  assert.equal(w.self.none, null);
});

test('a big first paint is cut into patches the frame accepts (ops per patch, bytes per patch)', async () => {
  const w = worker(`
    var rows = [], st = { padding: '2px', color: 'red', 'text-align': 'left', 'font-size': '12px', 'line-height': 1.2 };
    for (var i = 0; i < 900; i++) { rows.push(drishti.h('tr', { style: st }, drishti.h('td', { style: st }, 'row ' + i), drishti.h('td', { class: 'dr-num', style: st }, String(i * 3)))); }
    drishti.render(drishti.h('table', { class: 'dr-table' }, drishti.h('tbody', null, rows)));`);
  await tick();
  const patches = w.sent.filter((m) => m.t === 'patch');
  assert.ok(patches.length >= 2, 'cut: ' + patches.length);
  patches.forEach((p) => { assert.ok(p.ops.length <= 20000); assert.ok(F.sizeOf(p, 1048576) <= 1048576); });
  w.applyPatches();
  assert.equal(w.root.firstChild.querySelectorAll('tr').length, 900);
});
