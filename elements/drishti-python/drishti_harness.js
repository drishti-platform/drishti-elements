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
/* The Python harness (drishti_harness.html). window.__harness is what the browser test reads: {ready, error, checks: {name: true|message},
   times: {coldMs, firstNumpyMs, scipyMs, restartMs, cachedMs}, states, runtime, pageWasm}. ?runtime= sets the runtime's address (the host's
   part); ?table= the function table's address. */
(function () {
  'use strict';
  const P = window.Drishti.elements.python, M = window.Drishti.elements.math, q = new URLSearchParams(location.search);
  const h = (window.__harness = { ready: false, error: null, checks: {}, times: {}, states: [], runtime: null, pageWasm: null });
  const runtimeBase = q.get('runtime') || '/pyodide/314.0.7/';
  const tableUrl = q.get('table') || '/tests/elements/python-functions/functions.json';
  const workerUrl = q.get('worker') || '../drishti-python/drishti_python-worker.js';
  const ok = (name, cond, why) => { h.checks[name] = cond ? true : (why || 'failed'); h.step = name; };
  const x = new Float64Array(20000);
  let s = 3;
  for (let i = 0; i < x.length; i++) { s = (s * 16807) % 2147483647; x[i] = (s / 2147483647 - 0.5) * 40 + Math.sin(i / 50) * 5; }
  const gammaX = new Float64Array(400);
  for (let i = 0; i < gammaX.length; i++) { s = (s * 16807) % 2147483647; const u = s / 2147483647; gammaX[i] = -Math.log(1 - u) * 1.5 + 0.01; }
  const ps = new Float64Array([0.01, 0.5, 0.99]);
  const now = () => performance.now();
  const close = (a, b) => Math.abs(a - b) <= 1e-12 * Math.abs(b);
  // the page itself: its policy has no 'wasm-unsafe-eval', so compiling the smallest module must be refused here
  const tiny = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]);
  const pageWasm = WebAssembly.compile(tiny).then(() => 'compiled', (e) => 'refused: ' + (e && e.name));

  fetch(tableUrl, { credentials: 'same-origin' }).then((r) => r.json()).then(async (functions) => {
    h.pageWasm = await pageWasm;
    const py = new P.PythonRunner({ runtimeBase, functions, workerUrl, idleMs: 0 });
    py.on('state', (e) => h.states.push(e.state));
    let t = now();
    await py.warm();
    h.times.coldMs = Math.round(now() - t);
    h.runtime = py.runtime;
    t = now();
    const q1 = await py.call('sample.quantiles', { x, ps, rule: 'R7' });
    h.times.firstNumpyMs = Math.round(now() - t);
    const twin = M.quantiles(x, ps, 'R7');
    ok('quantiles: Float64Array out, same as drishti-math', q1.value instanceof Float64Array && Array.from(q1.value).every((v, i) => close(v, twin[i])), JSON.stringify(Array.from(q1.value)));
    ok('the answer is a frozen preview', q1.preview === true && Object.isFrozen(q1) && q1.runtime === '314.0.7');
    const el = document.getElementById('figure');
    el.textContent = q1.value[2].toFixed(2);
    M.markPreview(el);
    ok('the figure carries the preview mark', el.getAttribute('data-drishti-preview') === 'true');
    const q2 = await py.call('sample.quantile', { x, p: 0.99, rule: 'R1' });
    ok('quantile R1: a number, same as drishti-math', close(q2.value, M.quantile(x, 0.99, 'R1')), String(q2.value));
    t = now();
    const g = await py.call('sample.fit_gamma', { x: gammaX }, { timeoutMs: 20000 });
    h.times.scipyMs = Math.round(now() - t);
    ok('fit_gamma: SciPy answers an object of numbers', g.value.shape > 0 && g.value.scale > 0 && Number.isFinite(g.value.loglik), JSON.stringify(g.value));
    const moved = Float64Array.from(x);
    const q3 = await py.call('sample.quantiles', { x: moved, ps: Float64Array.from(ps), rule: 'R7' }, { transfer: true });   // transfer moves every typed array of the call
    ok('transfer: the page\'s array moved, the answer the same', moved.length === 0 && close(q3.value[1], twin[1]));
    try { await py.call('sample.quantile', { x, p: 0.5, rule: 'R10' }); ok('a Python error rejects', false); } catch (e) {
      ok('a Python error rejects with its type and line', e instanceof P.PythonError && e.pythonType === 'ValueError' && Number.isInteger(e.line) && /Traceback/.test(e.detail || ''), e.message);
    }
    // a timeout ends the worker; the next call starts a fresh one (restart after cancel)
    const big = new Float64Array(3000000);
    for (let i = 0; i < big.length; i++) { big[i] = (i * 7919) % 1000003; }
    try { await py.call('sample.fit_gamma', { x: big.map((v) => v + 1) }, { timeoutMs: 5 }); ok('a timeout rejects', false, 'answered'); } catch (e) { ok('a timeout rejects and ends the worker', e.code === 'timeout' && py.state !== 'busy', e.code + ' ' + e.message); }
    t = now();
    const q4 = await py.call('sample.quantiles', { x, ps, rule: 'R7' });
    h.times.restartMs = Math.round(now() - t);
    ok('after the timeout a fresh worker answers', close(q4.value[0], twin[0]));
    // a cancelled queued call leaves the queue; the running one finishes
    const ac = new AbortController();
    const running = py.call('sample.quantiles', { x, ps, rule: 'R7' });
    const queued = py.call('sample.quantiles', { x, ps, rule: 'R7' }, { signal: ac.signal });
    ac.abort();
    const results = await Promise.allSettled([running, queued]);
    ok('a cancelled queued call rejects; the running one answers', results[0].status === 'fulfilled' && results[1].status === 'rejected' && results[1].reason.code === 'cancelled');
    t = now();
    await py.call('sample.quantiles', { x, ps, rule: 'R5' });
    h.times.cachedMs = Math.round(now() - t);
    py.dispose();
    // idle shutdown
    const idle = new P.PythonRunner({ runtimeBase, functions, workerUrl, idleMs: 300 });
    await idle.call('sample.quantile', { x: new Float64Array([1, 2, 3]), p: 0.5, rule: 'R7' });
    await new Promise((r) => setTimeout(r, 700));
    ok('idle: the worker ended', idle.state === 'off', idle.state);
    idle.dispose();
    // a runtime that is not there
    const none = new P.PythonRunner({ runtimeBase: '/no-runtime-here/', functions, workerUrl, startMs: 20000 });
    try { await none.warm(); ok('unavailable', false, 'started'); } catch (e) { ok('no runtime: unavailable', e.code === 'unavailable' && none.state === 'unavailable', e.code + ' ' + e.message); }
    none.dispose();
    const failed = Object.keys(h.checks).filter((k) => h.checks[k] !== true);
    document.getElementById('status').textContent = failed.length ? 'Failed: ' + failed.join(', ') : 'Python previews work (' + h.runtime + ')';
    h.ready = true;
  }).catch((e) => { h.error = String((e && e.stack) || e); h.ready = true; });
}());
