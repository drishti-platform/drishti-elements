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
/* drishti-python, the JavaScript API (PythonRunner) against a stand-in worker: the typed arrays in and out (copied, or moved with transfer),
   the checks of arguments against the declaration, the preview answer, timeouts and cancellation (the running call ends the worker, a queued
   one only leaves the queue, the rest go to a fresh worker), start-up failures and the start-up limit ('unavailable', sticky), idle shutdown,
   the host table's refusals and the one runner per page. The real worker and runtime: python-vectors.test.mjs and the browser test. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as P from '../../elements/drishti-python/src/drishti_index.js';

const SHA = 'a'.repeat(64);
const FUNCS = [
  { name: 'demo.echo', url: '/static/modules/demo/echo.py', sha256: SHA, packages: ['numpy'],
    in: { a: 'float64[]', b: 'float32[]', c: 'int32[]', d: 'uint8[]', m: 'matrix', n: 'number', s: 'string', f: 'boolean' },
    out: { a: 'float64[]', b: 'float32[]', c: 'int32[]', d: 'uint8[]', m: 'matrix', n: 'number', s: 'string', f: 'boolean' }, timeoutMs: 1000 },
  { name: 'demo.slow', url: '/static/modules/demo/slow.py', sha256: SHA, in: { x: 'float64[]' }, out: 'number', timeoutMs: 5000 },
  { name: 'demo.fail', url: '/static/modules/demo/fail.py', sha256: SHA, in: {}, out: 'number' },
  { name: 'demo.crash', url: '/static/modules/demo/crash.py', sha256: SHA, in: { x: 'float64[]' }, out: 'number' },
  { name: 'demo.fatal', url: '/static/modules/demo/fatal.py', sha256: SHA, in: {}, out: 'number' },
  { name: 'demo.unprepared', url: '/static/modules/demo/unprepared.py', sha256: SHA, in: {}, out: 'number', timeoutMs: 10 }
];

/** A stand-in for the Python worker: answers init and the demo functions the way the real worker's protocol does. */
function fakeWorkers(o) {
  o = o || {};
  const made = [];
  class W {
    constructor(url, opts) { this.url = String(url); this.opts = opts; this.terminated = false; this.got = []; made.push(this); }
    postMessage(m, transfer) {
      const copy = structuredClone(m, { transfer: transfer || [] });     // what the real postMessage does: a copy, the moved buffers detached here
      this.got.push(copy);
      if (o.onPost) { o.onPost(copy, this); }
      const answer = (r, t) => setTimeout(() => { if (!this.terminated && this.onmessage) { this.onmessage({ data: r }); } }, t || 1);
      if (copy.name === 'drishti.init') {
        if (o.init === 'never') { return; }
        if (o.init === 'fail') { answer({ id: copy.id, ok: false, error: { name: 'Error', message: 'CompileError: WebAssembly.instantiate(): refused by the policy' } }); return; }
        if (o.init === 'crash') { setTimeout(() => this.onerror && this.onerror({ message: 'the worker script answered 404', preventDefault() {} }), 1); return; }
        answer({ id: copy.id, progress: 'Preparing Python…' });
        answer({ id: copy.id, ok: true, value: { runtime: '314.0.7' }, ms: 0 }, 3);
        return;
      }
      if (copy.name !== 'demo.unprepared') { answer({ id: copy.id, started: true }); }       // prepared at once (demo.unprepared never is)
      if (copy.name === 'demo.echo') { answer({ id: copy.id, ok: true, value: copy.args, ms: 2 }); return; }
      if (copy.name === 'demo.fail') {
        answer({ id: copy.id, ok: false, error: { name: 'PythonError', message: 'division by zero', pythonType: 'ZeroDivisionError', line: 7, detail: 'Traceback (most recent call last):\n  ...' } });
        return;
      }
      if (copy.name === 'demo.fatal') { answer({ id: copy.id, ok: false, error: { name: 'RuntimeError', message: 'memory access out of bounds', pythonType: null, line: null, detail: null, fatal: true } }); return; }
      if (copy.name === 'demo.crash') { setTimeout(() => this.onerror && this.onerror({ message: 'out of memory', preventDefault() {} }), 1); return; }
      // demo.slow: answers only when told to
    }
    terminate() { this.terminated = true; }
  }
  return { W, made };
}

const runner = (o, w) => new P.PythonRunner(Object.assign({ runtimeBase: '/pyodide/314.0.7/', functions: FUNCS, workerUrl: '/static/w.js', Worker: w.W }, o || {}));
const echoArgs = () => ({
  a: new Float64Array([1.5, -2, NaN]), b: new Float32Array([0.25]), c: new Int32Array([-3, 4]), d: new Uint8Array([0, 255]),
  m: { data: new Float64Array([1, 2, 3, 4, 5, 6]), shape: [2, 3] }, n: 0.99, s: 'R7', f: true
});
const code = (c) => (e) => { assert.ok(e instanceof P.PythonError, String(e)); assert.equal(e.code, c, e.message); return true; };

test('typed arrays go in and come out as the same kinds; the answer is a frozen preview with the runtime named', async () => {
  const w = fakeWorkers(), py = runner({}, w);
  const states = [];
  py.on('state', (s) => states.push(s.state));
  const progress = [];
  py.on('progress', (p) => progress.push(p.text));
  assert.equal(py.state, 'off');
  const r = await py.call('demo.echo', echoArgs());
  assert.equal(r.preview, true); assert.equal(r.runtime, '314.0.7'); assert.equal(typeof r.ms, 'number');
  assert.ok(Object.isFrozen(r) && Object.isFrozen(r.value) && Object.isFrozen(r.value.m));
  assert.ok(r.value.a instanceof Float64Array && Number.isNaN(r.value.a[2])); assert.ok(r.value.b instanceof Float32Array);
  assert.ok(r.value.c instanceof Int32Array); assert.deepEqual(Array.from(r.value.d), [0, 255]); assert.deepEqual(r.value.m.shape, [2, 3]);
  assert.deepEqual(states, ['loading', 'ready', 'busy', 'ready']);
  assert.deepEqual(progress, ['Preparing Python…']);
  assert.equal(w.made.length, 1); assert.equal(w.made[0].url, '/static/w.js'); assert.deepEqual(w.made[0].opts, { type: 'module' });
  const init = w.made[0].got[0];
  assert.deepEqual(Object.keys(init).sort(), ['args', 'id', 'name']); assert.equal(init.args.runtime, '/pyodide/314.0.7/');
  assert.deepEqual(init.args.functions.map((f) => f.name), FUNCS.map((f) => f.name));
  assert.ok(w.made[0].got.every((m) => Object.keys(m).sort().join() === 'args,id,name'), 'every message is {id, name, args}: no code travels');
  assert.deepEqual(py.names(), FUNCS.map((f) => f.name).sort());
  py.dispose();
});

test('copied by default; moved with transfer: true (the page\'s arrays are then empty)', async () => {
  const w = fakeWorkers(), py = runner({}, w);
  const kept = echoArgs();
  await py.call('demo.echo', kept);
  assert.equal(kept.a.length, 3, 'copied: still usable');
  const moved = echoArgs();
  const r = await py.call('demo.echo', moved, { transfer: true });
  assert.equal(moved.a.length, 0); assert.equal(moved.m.data.length, 0);
  assert.equal(r.value.a.length, 3);
  py.dispose();
});

test('arguments are checked against the declaration on the page, before anything starts', async () => {
  const w = fakeWorkers(), py = runner({ maxBytes: 64 }, w);
  const a = echoArgs();
  await assert.rejects(py.call('demo.nothing', {}), code('shape'));
  await assert.rejects(py.call('demo.echo', Object.assign({}, a, { a: [1, 2] })), code('shape'));
  await assert.rejects(py.call('demo.echo', Object.assign({}, a, { b: new Float64Array(1) })), code('shape'));
  await assert.rejects(py.call('demo.echo', Object.assign({}, a, { extra: 1 })), code('shape'));
  const missing = Object.assign({}, a); delete missing.s;
  await assert.rejects(py.call('demo.echo', missing), code('shape'));
  await assert.rejects(py.call('demo.echo', Object.assign({}, a, { m: { data: new Float64Array(5), shape: [2, 3] } })), code('shape'));
  await assert.rejects(py.call('demo.slow', { x: new Float64Array(100) }), code('too-big'));
  assert.equal(w.made.length, 0, 'no worker for a refused call');
  py.dispose();
});

test('a Python error arrives as a PythonError with its type and line; the traceback only in detail', async () => {
  const w = fakeWorkers(), py = runner({}, w);
  await assert.rejects(py.call('demo.fail', {}), (e) => {
    assert.ok(e instanceof P.PythonError); assert.equal(e.pythonType, 'ZeroDivisionError'); assert.equal(e.line, 7);
    assert.equal(e.message, 'division by zero'); assert.match(e.detail, /Traceback/); assert.equal(e.code, 'python');
    return true;
  });
  assert.equal(py.state, 'ready', 'a Python error keeps the worker');
  assert.equal(w.made.length, 1);
  py.dispose();
});

test('a timeout ends the worker; the next call goes to a fresh one; a caller may ask for less than the declaration, never more', async () => {
  const w = fakeWorkers(), py = runner({}, w);
  await py.warm();
  const t0 = Date.now();
  await assert.rejects(py.call('demo.slow', { x: new Float64Array(2) }, { timeoutMs: 40 }), code('timeout'));
  assert.ok(Date.now() - t0 < 1000);
  assert.equal(w.made[0].terminated, true);
  assert.equal(py.state, 'off');
  const r = await py.call('demo.echo', echoArgs());
  assert.equal(r.preview, true);
  assert.equal(w.made.length, 2, 'a fresh worker');
  // a caller asking 60 s gets the declaration's 1 s at most (echo answers at once; the job's limit is what matters)
  const posted = [];
  const w2 = fakeWorkers({ onPost: (m) => posted.push(m) }), py2 = runner({}, w2);
  const slow = py2.call('demo.slow', { x: new Float64Array(1) }, { timeoutMs: 600000 });
  await py2.warm();
  assert.equal(py2.current.timeoutMs, 5000);
  // preparing (the file, the packages) has the start-up limit, not the call's: a 10 ms function still preparing after 60 ms is not ended
  const w3 = fakeWorkers(), py3 = runner({ startMs: 120 }, w3);
  await py3.warm();
  const t1 = Date.now();
  await assert.rejects(py3.call('demo.unprepared', {}), (e) => { assert.equal(e.code, 'timeout'); assert.match(e.message, /not prepared within/); return true; });
  assert.ok(Date.now() - t1 >= 100, 'ended by the start-up limit');
  py3.dispose();
  py2.dispose();
  await assert.rejects(slow, code('cancelled'));
  py.dispose();
});

test('cancelling the running call ends the worker; cancelling a queued call only takes it out of the queue', async () => {
  const w = fakeWorkers(), py = runner({}, w);
  await py.warm();
  const ac1 = new AbortController(), ac2 = new AbortController();
  const running = py.call('demo.slow', { x: new Float64Array(2) }, { signal: ac1.signal });
  const queued = py.call('demo.slow', { x: new Float64Array(2) }, { signal: ac2.signal });
  const after = py.call('demo.echo', echoArgs());
  assert.equal(py.queue.length, 2);
  ac2.abort();
  await assert.rejects(queued, code('cancelled'));
  assert.equal(w.made[0].terminated, false, 'a queued cancel keeps the worker');
  assert.equal(py.queue.length, 1);
  ac1.abort();
  await assert.rejects(running, code('cancelled'));
  assert.equal(w.made[0].terminated, true);
  const r = await after;
  assert.equal(r.preview, true);
  assert.equal(w.made.length, 2, 'the rest went to a fresh worker');
  await assert.rejects(py.call('demo.echo', echoArgs(), { signal: AbortSignal.abort() }), code('cancelled'));
  py.dispose();
});

test('a worker that dies mid-call: a copied call runs once more on a fresh worker; a call whose arrays moved asks to run again', async () => {
  const w = fakeWorkers(), py = runner({}, w);
  await assert.rejects(py.call('demo.crash', { x: new Float64Array(3) }), (e) => { assert.match(e.message, /stopped twice/); return true; });
  assert.equal(w.made.length, 2, 'the first worker, then one retry on a fresh one');
  await assert.rejects(py.call('demo.crash', { x: new Float64Array(3) }, { transfer: true }), code('run-again'));
  py.dispose();
});

test('a fatal interpreter is never kept as ready: the call fails, the worker is ended, the next call starts a fresh one (S15 review 6.7)', async () => {
  const w = fakeWorkers(), py = runner({}, w);
  await assert.rejects(py.call('demo.fatal', {}), (e) => { assert.ok(e instanceof P.PythonError); assert.equal(e.code, 'error'); assert.match(e.message, /runtime failed/); return true; });
  assert.equal(w.made[0].terminated, true, 'the broken worker was ended');
  assert.notEqual(py.state, 'ready');
  const r = await py.call('demo.echo', echoArgs());
  assert.equal(r.preview, true);
  assert.equal(w.made.length, 2, 'a fresh worker for the next call');
  py.dispose();
});

test('unavailable: no runtime set, a runtime the browser refuses, a worker file that does not load, the start-up limit; sticky', async () => {
  const none = new P.PythonRunner({ functions: FUNCS, Worker: fakeWorkers().W });
  await assert.rejects(none.call('demo.echo', echoArgs()), code('unavailable'));
  assert.equal(none.state, 'unavailable'); assert.match(none.why, /no runtime/);
  for (const init of ['fail', 'crash']) {
    const first = fakeWorkers({ init }), warmFirst = runner({}, first);
    await assert.rejects(warmFirst.warm(), code('unavailable'), 'warm() itself settles when the runtime cannot start');
    const w = fakeWorkers({ init }), py = runner({}, w);
    const states = [];
    py.on('state', (s) => states.push(s.state));
    await assert.rejects(py.call('demo.echo', echoArgs()), code('unavailable'));
    assert.deepEqual(states, ['loading', 'unavailable']);
    await assert.rejects(py.warm(), code('unavailable'));
    assert.equal(w.made.length, 1, 'sticky: no second try');
  }
  const w = fakeWorkers({ init: 'never' }), py = runner({ startMs: 30 }, w);
  await assert.rejects(py.warm(), (e) => { assert.equal(e.code, 'unavailable'); assert.match(e.message, /did not start within/); return true; });
  assert.equal(w.made[0].terminated, true);
  const ac = new AbortController();
  const w2 = fakeWorkers({ init: 'never' }), py2 = runner({}, w2);
  const warming = py2.warm({ signal: ac.signal });
  ac.abort();
  await assert.rejects(warming, code('cancelled'));
  py2.dispose();
});

test('the worker ends after idleMs without a call, and starts again on the next', async () => {
  const w = fakeWorkers(), py = runner({ idleMs: 20 }, w);
  await py.call('demo.echo', echoArgs());
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(py.state, 'off'); assert.equal(w.made[0].terminated, true);
  await py.call('demo.echo', echoArgs());
  assert.equal(w.made.length, 2);
  py.dispose();
  await assert.rejects(py.call('demo.echo', echoArgs()), code('cancelled'));
});

test('the host table refuses what a host must not set: another origin, a bad hash, a package outside the runtime, an unknown kind', () => {
  const one = (f) => () => P.functionTable([Object.assign({ name: 'm.f', url: '/static/f.py', sha256: SHA, in: {}, out: 'number' }, f)]);
  assert.doesNotThrow(one({}));
  assert.throws(one({ url: 'https://elsewhere.test/f.py' }), /path on this origin/);
  assert.throws(one({ url: '//elsewhere.test/f.py' }), /path on this origin/);
  assert.throws(one({ url: 'data:text/plain,import os' }), /path on this origin/);
  assert.throws(one({ sha256: 'abc' }), /sha256/);
  assert.throws(one({ packages: ['pandas'] }), /not in the runtime/);
  assert.throws(one({ packages: ['micropip'] }), /not in the runtime/);
  assert.throws(one({ out: 'float128[]' }), /no kind/);
  assert.throws(one({ in: { 'a-b': 'number' } }), /Python name/);
  assert.throws(one({ name: 'f' }), /module/);
  assert.throws(one({ timeoutMs: -1 }), /timeoutMs/);
  const t = P.functionTable([{ name: 'm.f', url: '/static/f.py', sha256: SHA, in: { x: 'float64[]' }, out: 'number' }]);
  assert.ok(Object.isFrozen(t) && Object.isFrozen(t['m.f'])); assert.equal(t['m.f'].timeoutMs, 2000); assert.equal(t['m.f'].function, 'f');
});

test('one runner per page through the kernel registry; the library is a preview, on request only', () => {
  const a = P.PythonRunner.shared({ runtimeBase: '/pyodide/314.0.7/', functions: FUNCS }), b = P.PythonRunner.shared({});
  assert.equal(a, b);
  a.dispose();
  const c = P.PythonRunner.shared({ functions: [] });
  assert.notEqual(c, a);
  c.dispose();
  const lib = JSON.parse(readFileSync(new URL('../../elements/drishti-python/drishti_library.json', import.meta.url), 'utf8'));
  assert.equal(lib.stability, 'preview'); assert.deepEqual(lib.requires, ['drishti-kernel']);
  assert.ok(!('indexOrder' in lib), 'not in the default index load');
  assert.equal(P.PYTHON_WORKER, 'elements/drishti-python/drishti_python-worker.js');
});

test('the worker unregisters js and pyodide_js from Pyodide before the prelude, and answers nothing more after a fatal error (S15 review 6.5, 6.7)', () => {
  const src = readFileSync(new URL('../../elements/drishti-python/drishti_python-worker.js', import.meta.url), 'utf8');
  const boot = src.slice(src.indexOf('async function boot('), src.indexOf('py.runPython(PRELUDE)'));
  assert.match(boot, /\['js', 'pyodide_js'\]\.forEach\(\(n\) => \{ try \{ py\.unregisterJsModule\(n\); \}/);
  assert.match(src, /if \(fatal\) \{ post\(\{ id, ok: false, error: fatal \}\); return; \}/);
  assert.match(src, /out\.fatal = true;/);
});
