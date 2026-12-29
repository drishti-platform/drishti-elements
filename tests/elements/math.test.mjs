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
/* Drishti Math: what the shared vectors do not show. The worker runner over the real worker module behind a message shim (messages copied as
   the browser copies them, delivered later): the same answers in the worker and on the page's thread, a Matrix and a frozen fit back
   whole, a refusal crossing as a MathError, an unknown or page-only name refused, the fallback when no worker can start and when the worker
   stops, moved arrays, cancel. The preview marker on a minimal document. Required arguments and the input rule of f64. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../../elements/drishti-math/src/drishti_index.js';
import { makeDoc } from '../support/fake_dom.mjs';

const scope = { onmessage: null, postMessage: null };
globalThis.self = scope;
await import('../../elements/drishti-math/drishti_math-worker.js');
let started = 0, delivered = 0;
class ShimWorker {
  constructor(url, o) {
    started++; this.url = url; this.type = o && o.type; this.onmessage = null; this.onerror = null; this.dead = false;
    scope.postMessage = (data, transfer) => { this.moved = (transfer || []).length; setImmediate(() => { if (!this.dead && this.onmessage) { delivered++; this.onmessage({ data: structuredClone(data) }); } }); };
  }
  postMessage(msg, transfer) { const copy = structuredClone(msg, { transfer: transfer || [] }); setImmediate(() => { if (!this.dead) { scope.onmessage({ data: copy }); } }); }
  terminate() { this.dead = true; }
}
const x = Float64Array.from({ length: 2000 }, (_, i) => Math.sin(i * 0.37) * 10 + i * 0.001);
const rows = Array.from({ length: 60 }, (_, i) => [Math.cos(i), Math.sin(i * 1.3), (i % 7) - 3]);
const y = rows.map((r, i) => 1 + 2 * r[0] - r[1] + 0.5 * r[2] + Math.sin(i * 7.1) * 0.1);

test('the worker gives the page thread\'s answers, to the bit', async () => {
  const w = new M.MathRunner({ Worker: ShimWorker, url: 'shim.js' }), p = new M.MathRunner({ worker: false });
  assert.equal(w.usesWorker(), true); assert.equal(p.usesWorker(), false);
  const calls = [['quantiles', [x, [0.01, 0.5, 0.99], 'R7']], ['summary', [x]], ['rollingVariance', [x, 50, 1]], ['ewmaVariance', [x, 0.94, NaN]],
    ['covarianceMatrix', [rows, 1]], ['ols', [rows, y, true]], ['normalQuantile', [0.975]], ['histogram', [x, 12, NaN, NaN]]];
  for (const [name, args] of calls) {
    const a = await w.run(name, args), b = await p.run(name, args), direct = M[name](...args);
    assert.deepEqual(a, b, name + ': worker and page');
    if (direct instanceof M.Matrix) { assert.ok(a instanceof M.Matrix, name + ': a Matrix comes back'); assert.deepEqual(a.toRows(), direct.toRows()); } else { assert.deepEqual(a, direct, name + ': worker and direct call'); }
  }
  assert.equal(started, 1, 'one worker, started once'); assert.ok(delivered >= calls.length);
  const fit = await w.run('ols', [rows, y, true]);
  assert.ok(Object.isFrozen(fit) && fit.coefficients instanceof Float64Array);
  w.destroy();
});

test('refusals cross as MathError; unknown and page-only names are refused', async () => {
  const w = new M.MathRunner({ Worker: ShimWorker, url: 'shim.js' });
  await assert.rejects(w.run('quantile', [[], 0.5, 'R7']), (e) => e instanceof M.MathError && /at least one value/.test(e.message));
  await assert.rejects(w.run('normal', [0, 1]), M.MathError);
  for (const pageOnly of ['cholesky', 'lu', 'qr', 'findRoot', 'minimiseScalar', 'nelderMead', 'simpson', 'integrate', 'curve']) { await assert.rejects(w.run(pageOnly, []), M.MathError, pageOnly); }
  const sol = await w.run('solve', [[[4, 1], [1, 3]], [1, 2]]);
  assert.deepEqual(sol, M.solve([[4, 1], [1, 3]], [1, 2]), 'solve runs in the worker');
  await assert.rejects(w.run('constructor', []), M.MathError);
  await assert.rejects(w.run('nothing', []), M.MathError);
  assert.ok(w.names().includes('quantiles') && !w.names().includes('curve') && !w.names().includes('MathError'));
  w.destroy();
});

test('no worker: the page thread answers; a worker that stops hands its waiting runs to the page', async () => {
  class Refused { constructor() { throw new Error('worker-src forbids it'); } }
  const r = new M.MathRunner({ Worker: Refused, url: 'x.js' });
  assert.equal(await r.run('mean', [[1, 2, 3]]), 2);
  assert.equal(r.usesWorker(), false);
  class Dies { constructor() { setImmediate(() => this.onerror && this.onerror({ preventDefault() {} })); } postMessage() {} terminate() {} }
  const d = new M.MathRunner({ Worker: Dies, url: 'x.js' });
  assert.equal(await d.run('median', [[5, 1, 3]]), 3);
  assert.equal(d.usesWorker(), false);
});

test('moved arrays and cancel', async () => {
  const w = new M.MathRunner({ Worker: ShimWorker, url: 'shim.js' });
  const big = Float64Array.from(x);
  const s = await w.run('sum', [big], { transfer: true });
  assert.equal(big.length, 0, 'the array moved to the worker');
  assert.equal(s, M.sum(x));
  const pending = w.run('summary', [x]);
  w.cancel();
  await assert.rejects(pending, /cancelled/);
  assert.equal(await w.run('mean', [[2, 4]]), 3, 'a new worker after cancel');
  w.destroy();
});

test('the preview marker: the word, the description, the attribute; once; taken away', () => {
  const doc = makeDoc(), el = doc.createElement('span');
  el.textContent = '1,234,567';
  const mark = M.markPreview(el);
  assert.equal(el.getAttribute('data-drishti-preview'), 'true');
  assert.equal(mark.textContent, 'Preview');
  assert.match(mark.getAttribute('aria-description'), /official figure comes from the server/);
  M.markPreview(el, { label: 'Aperçu' });
  assert.equal(el.children.filter((c) => c.className === 'drishti-preview-mark').length, 1);
  assert.equal(mark.textContent, 'Aperçu');
  M.unmarkPreview(el);
  assert.equal(el.getAttribute('data-drishti-preview'), null);
  assert.equal(el.children.length, 0);
  assert.throws(() => M.markPreview(null), TypeError);
});

test('required arguments and words: no defaults, the server\'s spellings', () => {
  assert.throws(() => M.variance([1, 2, 3]), M.MathError);
  assert.throws(() => M.quantile([1, 2], 0.5), M.MathError);
  assert.throws(() => M.skewness([1, 2, 3, 9], 'sample'), M.MathError);
  assert.throws(() => M.rank([1, 2], 'average'), M.MathError);
  assert.throws(() => M.curve([0, 1], [0, 1], 'linear', 'FLAT'), M.MathError);
  assert.throws(() => M.normal(0), M.MathError);
  assert.throws(() => M.ewmaVariance([0.01], 0.94), M.MathError);
  assert.equal(M.skewness([1, 2, 3, 9], 'SAMPLE'), M.summary([1, 2, 3, 9]).sampleSkewness);
});

test('f64: a Float64Array in place, holes as NaN, other things refused', () => {
  const a = new Float64Array([1, 2]);
  assert.equal(M.f64(a), a);
  assert.ok(Number.isNaN(M.f64([1, null, undefined])[1]) && Number.isNaN(M.f64([1, null, undefined])[2]));
  assert.throws(() => M.f64([1, '']), M.MathError);
  assert.throws(() => M.f64([1, '2']), M.MathError);
  assert.throws(() => M.f64([true]), M.MathError);
  assert.throws(() => M.f64('12'), M.MathError);
  assert.ok(Number.isNaN(M.mean([1, null, 3])), 'a hole follows the NaN rule of mean');
  assert.throws(() => M.quantile([1, null, 3], 0.5, 'R7'), M.MathError, 'and the refusal of quantile');
  const before = Float64Array.from(x);
  M.quantiles(x, [0.5], 'R7'); M.summary(x); M.rank(x, 'AVERAGE');
  assert.deepEqual(x, before, 'inputs are never changed');
});

test('deterministic: the same answer every run', () => {
  const a = M.summary(x), b = M.summary(Float64Array.from(x));
  assert.deepEqual(a, b);
  assert.equal(M.studentT(7).quantile(0.01), M.studentT(7).quantile(0.01));
});
