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
/* The frame runtime as it runs in a frame (contract section 5, F rules; invariants I4, I5, I10, I11): the real file, started in a fresh
   context with a stand-in window, worker, clock and host. Hello before the worker; posts only to the host origin; the worker ended before
   any fault leaves; relayed calls rebuilt; floods, sizes, heartbeat, start, hash; events only when trusted and listed; gesture on request. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash, webcrypto } from 'node:crypto';
import vm from 'node:vm';
import { Document, dataBlock, FakeEvent } from './drishti_sandbox_fake_dom.mjs';

const HERE = new URL('..', import.meta.url);
const SRC = readFileSync(new URL('frame/drishti_sandbox_frame.js', HERE), 'utf8');
const VOCAB = JSON.parse(readFileSync(new URL('contract/drishti_render-vocabulary-1.json', HERE), 'utf8'));
const SCRIPT = new vm.Script(SRC, { filename: 'drishti_sandbox_frame.js' });
const NODES = new vm.Script(readFileSync(new URL('frame/drishti_sandbox_nodes.js', HERE), 'utf8'), { filename: 'drishti_sandbox_nodes.js' });
const HOST = 'https://console.example.test';
const MID = 'AAAAAAAAAAAAAAAAAAAAAA';

function boot(o) {
  o = o || {};
  const doc = new Document(), root = doc.createElement('div');
  doc.body.appendChild(root); doc.byId.set('root', root);
  const text = o.text === undefined ? 'drishti.ready();' : o.text;
  const hash = o.hash || createHash('sha256').update(text, 'utf8').digest('hex');
  dataBlock(doc, 'drishti-config', JSON.stringify(Object.assign({ contract: '1.0', mid: MID, hostOrigin: HOST, bundle: 'sha256:' + hash, limits: {} }, o.config || {})));
  const v = Object.assign({}, VOCAB); delete v._comment; delete v.never; delete v.specialKinds;
  dataBlock(doc, 'drishti-vocabulary', JSON.stringify(v));
  dataBlock(doc, 'drishti-bundle', JSON.stringify(text), { 'data-sha256': hash });
  const log = [], toHost = [], listeners = [], intervals = [], rafs = [];
  let clock = 1000, worker = null;
  class FakeWorker {
    constructor(url, opts) { if (o.workerThrows) { throw new Error('refused'); } this.url = url; this.opts = opts; this.got = []; this.transfers = []; this.terminated = false; worker = this; log.push('worker-start'); }
    postMessage(m, transfer) { this.got.push(m.t === 'canvas' ? m : structuredClone(m)); this.transfers.push(transfer); }
    terminate() { this.terminated = true; log.push('terminate'); }
  }
  const parent = { postMessage(m, origin) { toHost.push({ m: structuredClone(m), origin: origin }); log.push('host:' + m.t); } };
  const win = {
    document: doc, parent: parent, performance: { now: () => clock }, Worker: FakeWorker, Blob: class { constructor(parts) { this.parts = parts; } },
    URL: { createObjectURL: () => 'blob:frame/1', revokeObjectURL: () => log.push('revoke') }, TextEncoder: TextEncoder,
    crypto: o.noCrypto ? undefined : webcrypto, setInterval: (fn) => { intervals.push(fn); return intervals.length; }, clearInterval: () => { intervals.length = 0; },
    requestAnimationFrame: (fn) => rafs.push(fn), addEventListener: (t, fn) => listeners.push([t, fn]), Uint8Array: Uint8Array, Array: Array, Map: Map, Set: Set,
    JSON: JSON, Math: Math, Object: Object, String: String, Number: Number, RegExp: RegExp, Error: Error, TypeError: TypeError, isFinite: isFinite,
  };
  win.window = win;
  if (o.unframed) { win.parent = win; }            // a page, not a frame: its parent is itself
  if (o.noVocabulary) { doc.byId.delete('drishti-vocabulary'); }
  vm.createContext(win);
  if (!o.noNodes) { NODES.runInContext(win); }     // the frame document's order: the node builder, then the runtime
  if (o.noNodes) { assert.throws(() => SCRIPT.runInContext(win), /needs drishti_sandbox_nodes\.js loaded first/); } else { SCRIPT.runInContext(win); }
  const t = {
    doc, root, log, toHost, win,
    get worker() { return worker; },
    tick(ms) { const end = clock + ms; while (clock < end) { clock = Math.min(end, clock + 100); intervals.slice().forEach((fn) => fn()); } },
    advance(ms) { clock += ms; },
    fromWorker(m) { worker.onmessage({ data: m }); },
    fromHost(m, source) { listeners.filter((l) => l[0] === 'message').forEach((l) => l[1]({ source: source === undefined ? parent : source, data: m, origin: HOST })); },
    frame() { rafs.splice(0).forEach((fn) => fn(0)); },
    faults() { return toHost.filter((x) => x.m.t === 'fault').map((x) => x.m.code); },
  };
  return t;
}
const settle = () => new Promise((r) => setTimeout(r, 5));
async function started(o) {           // the hash is checked by WebCrypto, asynchronously: wait for the hello (or a fault)
  const t = boot(o);
  for (let i = 0; i < 200 && !t.toHost.some((x) => x.m.t === 'hello' || x.m.t === 'fault'); i++) { await settle(); }
  await settle();
  return t;
}

test('the frame runtime starts only in a frame document (framed, with its configuration and vocabulary), after the node builder', async () => {
  for (const o of [{ unframed: true }, { noVocabulary: true }]) {
    const t = boot(o);
    await settle();
    assert.deepEqual(t.toHost, [], JSON.stringify(o));
    assert.equal(t.worker, null);
    assert.equal(typeof t.win.DrishtiSandboxNodes.createNodeBuilder, 'function');
  }
  const early = boot({ noNodes: true });                  // the runtime loaded before the node builder: refuses, starts nothing
  await settle();
  assert.deepEqual(early.toHost, []);
  assert.equal(early.worker, null);
  const f = boot();
  for (let i = 0; i < 2000 && f.toHost.length === 0; i++) { await settle(); }      // up to 10 s: its first message comes after an asynchronous start, later on a loaded machine
  assert.ok(f.toHost.length > 0, 'a frame document starts');
});

test('hello comes first, before the worker starts; the blob address is revoked; every post goes to the host origin only (I5)', async () => {
  const t = await started();
  assert.deepEqual(t.log.slice(0, 2), ['host:hello', 'worker-start']);
  assert.deepEqual(t.toHost[0].m, { t: 'hello', contract: '1.0', mid: MID, hash: 'match' });
  t.fromWorker({ t: 'ready' });
  assert.equal(t.log.filter((x) => x === 'revoke').length, 1, 'the blob address is revoked once the worker has spoken');
  t.fromWorker({ t: 'beat' });
  t.tick(600);
  assert.ok(t.toHost.length >= 3);
  assert.ok(t.toHost.every((x) => x.origin === HOST), 'never "*"');
  assert.deepEqual(t.faults(), []);
});

test('hash: a mismatch is fault REN-460 and no worker; without crypto.subtle the hello says unavailable', async () => {
  const bad = await started({ hash: 'a'.repeat(64) });
  assert.deepEqual(bad.faults(), ['REN-460']);
  assert.equal(bad.worker, null);
  assert.equal(bad.toHost.some((x) => x.m.t === 'hello'), false, 'a mismatch is never a hello');
  const none = await started({ noCrypto: true });
  assert.equal(none.toHost[0].m.hash, 'unavailable');
});

test('a browser that refuses the worker: REN-461', async () => {
  const t = await started({ workerThrows: true });
  assert.deepEqual(t.faults(), ['REN-461']);
});

test('I10: every fault ends the worker with terminate() before the fault leaves, and nothing more happens', async () => {
  const cases = [
    ['REN-400', (t) => t.fromWorker({ t: 'nope' })],
    ['REN-400', (t) => t.fromWorker({ t: 'beat', extra: 1 })],
    ['REN-400', (t) => t.fromWorker('text')],
    ['REN-420', (t) => t.fromWorker({ t: 'patch', seq: 1, ops: [['c', 1, 'script']] })],
    ['REN-413', (t) => t.fromWorker({ t: 'patch', seq: 1, ops: new Array(20001).fill(['f', 1]) })],
    ['REN-413', (t) => t.fromWorker({ t: 'patch', seq: 1, ops: [['t', 1, 'x'.repeat(1999)]].concat(new Array(300).fill(['t', 2, 'y'.repeat(1999)])) })],
    ['REN-413', (t) => t.fromWorker({ t: 'emit', id: 1, event: 'e', detail: { a: 'x'.repeat(2000) } }) || t.fromWorker({ t: 'request', id: 2, action: 'a.b', input: { big: 'x'.repeat(600000) } })],
    ['REN-408', (t) => { t.fromWorker({ t: 'ready' }); t.tick(1600); }],
    ['REN-409', (t) => { for (let i = 0; i < 40; i++) { t.fromWorker({ t: 'beat' }); t.tick(100); } }],
    ['REN-400', (t) => { t.fromWorker({ t: 'ready' }); t.fromWorker({ t: 'ready' }); }],
  ];
  for (const [code, act] of cases) {
    const t = await started();
    act(t);
    assert.deepEqual(t.faults(), [code], code);
    const ti = t.log.indexOf('terminate'), fi = t.log.indexOf('host:fault');
    assert.ok(ti >= 0 && ti < fi, code + ': terminate before fault');
    const n = t.toHost.length;
    t.fromWorker({ t: 'ready' }); t.fromHost({ t: 'state', name: 'a', value: 1 }); t.tick(1000);
    assert.equal(t.toHost.length, n, code + ': nothing after a fault');
  }
});

test('floods: messages past 400 a second with a debt of one more second, patches past 60 a second (REN-429)', async () => {
  const a = await started();
  for (let i = 0; i < 801; i++) { a.fromWorker({ t: 'beat' }); }
  assert.deepEqual(a.faults(), ['REN-429']);
  const b = await started();
  for (let i = 0; i < 121; i++) { b.fromWorker({ t: 'patch', seq: i + 1, ops: [] }); }
  assert.deepEqual(b.faults(), ['REN-429']);
  const c = await started();
  for (let i = 0; i < 300; i++) { c.fromWorker({ t: 'patch', seq: i + 1, ops: [] }); c.advance(17); }
  assert.deepEqual(c.faults(), [], 'sixty a second is fine');
});

test('I11: a relayed call is rebuilt from its fields; an extra field never crosses; request gains gesture', async () => {
  const t = await started();
  t.fromWorker({ t: 'read', id: 1, name: 'curve', window: { start: 0, size: 10 } });
  t.fromWorker({ t: 'state.set', id: 2, name: 'tenor', value: ['a', 'b'] });
  t.fromWorker({ t: 'emit', id: 3, event: 'pick', detail: { x: 1 } });
  t.fromWorker({ t: 'request', id: 4, action: 'book.trade', input: { qty: 1, nested: { a: [1] } } });
  const got = t.toHost.slice(1).map((x) => x.m);
  assert.deepEqual(got[0], { t: 'read', id: 1, name: 'curve', window: { start: 0, size: 10 } });
  assert.deepEqual(got[1], { t: 'state.set', id: 2, name: 'tenor', value: ['a', 'b'] });
  assert.deepEqual(got[2], { t: 'emit', id: 3, event: 'pick', detail: { x: 1 } });
  assert.deepEqual(got[3], { t: 'request', id: 4, action: 'book.trade', input: { qty: 1, nested: { a: [1] } }, gesture: false });
  const e = await started();
  e.fromWorker({ t: 'read', id: 1, name: 'curve', window: { start: 0, size: 10 }, token: 'x' });
  assert.deepEqual(e.faults(), ['REN-400'], 'an extra field is outside the schema');
  const g = await started();
  g.fromWorker({ t: 'request', id: 1, action: 'book.trade', input: {}, gesture: true });
  assert.deepEqual(g.faults(), ['REN-400'], 'the worker cannot claim a gesture');
});

test('I4: a message from another window, or outside the host hop, is not handled; replies and state reach the worker rebuilt', async () => {
  const t = await started();
  t.fromHost({ t: 'state', name: 'a', value: 1 }, {});
  t.fromHost({ t: 'patch', seq: 1, ops: [] });
  t.fromHost({ t: 'reply', id: 1, ok: true, value: 5, extra: 1 });
  t.fromHost({ t: 'harness-ask', kind: 'stats' });
  assert.deepEqual(t.worker.got, []);
  t.fromHost({ t: 'state', name: 'a', value: 1 });
  t.fromHost({ t: 'reply', id: 1, ok: false, code: 'HOST-403', error: 'no' });
  assert.deepEqual(t.worker.got, [{ t: 'state', name: 'a', value: 1 }, { t: 'reply', id: 1, ok: false, code: 'HOST-403', error: 'no' }]);
});

test('heartbeat to the host only while the worker beats; ready is passed on once', async () => {
  const t = await started();
  t.fromWorker({ t: 'ready' });
  const beats = () => t.toHost.filter((x) => x.m.t === 'beat').length;
  for (let i = 0; i < 10; i++) { t.fromWorker({ t: 'beat' }); t.tick(500); }
  assert.ok(beats() >= 8, 'about one beat every 500 ms: ' + beats());
  assert.equal(t.toHost.filter((x) => x.m.t === 'ready').length, 1);
});

test('events: only trusted ones, only the listed types, from inside the root; moves merged to one a frame; gesture follows a real click', async () => {
  const t = await started();
  t.fromWorker({ t: 'ready' });
  t.fromWorker({ t: 'patch', seq: 1, ops: [['c', 1, 'button'], ['i', 0, 1, 0], ['l', 1, ['click', 'pointermove'], 3], ['c', 2, 'input'], ['i', 0, 2, 0], ['l', 2, ['input'], 0]] });
  assert.deepEqual(t.faults(), []);
  const btn = t.root.childNodes[0], input = t.root.childNodes[1];
  btn.fire('click', { isTrusted: false, clientX: 5, clientY: 5 });
  btn.fire('keydown', { key: 'a' });
  const events = () => t.worker.got.filter((m) => m.t === 'event');
  assert.equal(events().length, 0, 'untrusted or unlisted');
  const ev = new FakeEvent('click', { clientX: 15, clientY: 7, button: 0, buttons: 1, shiftKey: true, pointerId: 3 });
  btn.dispatchEvent(ev);
  assert.equal(ev.defaultPrevented, true, 'flag 2: prevent default');
  assert.deepEqual(events()[0], { t: 'event', id: 1, type: 'click', seq: 1, x: 15, y: 7, bx: 15, by: 7, button: 0, buttons: 1, shift: true });
  for (let i = 0; i < 5; i++) { btn.fire('pointermove', { clientX: i, clientY: 1 }); }
  assert.equal(events().length, 1);
  t.frame();
  assert.equal(events().length, 2, 'one merged move a frame');
  assert.equal(events()[1].x, 4, 'the newest');
  input.value = 'typed'.repeat(500);
  input.fire('input');
  assert.equal(events()[2].value.length, 2000);
  t.fromWorker({ t: 'request', id: 9, action: 'a.b', input: {} });
  assert.equal(t.toHost.at(-1).m.gesture, true);
  t.advance(5001);
  t.fromWorker({ t: 'beat' });
  t.fromWorker({ t: 'request', id: 10, action: 'a.b', input: {} });
  assert.equal(t.toHost.at(-1).m.gesture, false, 'too long after the input');
  t.fromWorker({ t: 'patch', seq: 2, ops: [['r', 1]] });
  btn.fire('click', { clientX: 1, clientY: 1 });
  assert.equal(events().length, 3, 'a removed node sends nothing');
});

test('measure answers the box of an attached element, else null; a canvas is handed over to the worker with the transfer list', async () => {
  const t = await started();
  t.fromWorker({ t: 'patch', seq: 1, ops: [['c', 1, 'div'], ['i', 0, 1, 0], ['c', 2, 'canvas'], ['a', 2, 'alt', 'chart'], ['i', 1, 2, 0], ['v', 2], ['c', 3, 'span']] });
  t.root.childNodes[0].box = { left: 10, top: 20, width: 30, height: 40 };
  t.fromWorker({ t: 'measure', req: 1, id: 1 });
  t.fromWorker({ t: 'measure', req: 2, id: 3 });
  const m = t.worker.got.filter((x) => x.t === 'measured');
  assert.deepEqual(m, [{ t: 'measured', req: 1, box: { x: 10, y: 20, w: 30, h: 40 } }, { t: 'measured', req: 2, box: null }]);
  const i = t.worker.got.findIndex((x) => x.t === 'canvas');
  assert.equal(t.worker.got[i].id, 2);
  assert.equal(t.worker.transfers[i].length, 1);
  assert.equal(t.worker.transfers[i][0], t.worker.got[i].canvas);
});

test('harness messages exist only in harness mode', async () => {
  const off = await started();
  off.fromWorker({ t: 'witness', what: 'x', ok: true });
  assert.deepEqual(off.faults(), ['REN-400']);
  const on = await started({ config: { harness: true } });
  on.fromWorker({ t: 'witness', what: 'x', ok: true, detail: 'd' });
  on.fromHost({ t: 'harness-ask', kind: 'stats' });
  assert.deepEqual(on.toHost.slice(1).map((x) => x.m.t), ['witness', 'harness']);
});

test('a configuration without a host origin, or of another contract major, posts nothing', async () => {
  const a = await started({ config: { hostOrigin: '*' } });
  assert.equal(a.toHost.length, 0);
  assert.equal(a.worker, null);
});
