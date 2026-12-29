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
/* The maths harness (drishti_harness.html): the same calls on the page and through MathRunner, compared value for value, and the preview
   marker on a figure. window.__harness is what the browser test reads: {ready, same, usesWorker, mismatches, marked, error}. */
(function () {
  'use strict';
  const M = window.Drishti.elements.math, q = new URLSearchParams(location.search);
  const h = (window.__harness = { ready: false, same: false, usesWorker: null, mismatches: [], marked: false, error: null });
  const x = new Float64Array(20000);
  let s = 3;
  for (let i = 0; i < x.length; i++) { s = (s * 16807) % 2147483647; x[i] = (s / 2147483647 - 0.5) * 40 + Math.sin(i / 50) * 5; }
  const rows = [];
  for (let i = 0; i < 80; i++) { rows.push([x[i], x[i + 100], x[i + 200]]); }
  const y = rows.map((r, i) => 1 + 0.5 * r[0] - 0.2 * r[1] + x[i + 300] * 0.1);
  const calls = [['quantiles', [x, [0.01, 0.5, 0.99], 'R7']], ['summary', [x]], ['rollingVariance', [x, 250, 1]], ['ewma', [x, 0.06]],
    ['covarianceMatrix', [rows, 1]], ['ols', [rows, y, true]], ['histogram', [x, 20, NaN, NaN]], ['solve', [[[4, 1, 0], [1, 3, 1], [0, 1, 2]], [1, 2, 3]]],
    ['regularizedBeta', [0.3, 2.5, 7]]];
  const plain = (v) => JSON.stringify(v, (k, val) => (ArrayBuffer.isView(val) ? Array.from(val) : val instanceof M.Matrix ? { rows: val.rows, cols: val.cols, data: Array.from(val.data) } : (typeof val === 'number' && !Number.isFinite(val) ? String(val) : val)));
  const runner = new M.MathRunner(q.get('worker') === 'false' ? { worker: false } : {});
  calls.reduce((at, c) => at.then(() => runner.run(c[0], c[1]).then((got) => { if (plain(got) !== plain(M[c[0]](...c[1]))) { h.mismatches.push(c[0]); } })), Promise.resolve())
    .then(() => runner.run('quantile', [[], 0.5, 'R7']).then(() => { h.mismatches.push('a refusal did not reject'); }, (e) => { if (!(e instanceof M.MathError)) { h.mismatches.push('a refusal is not a MathError'); } }))
    .then(() => {
      const el = document.getElementById('figure');
      el.textContent = M.quantile(x, 0.99, 'R7').toFixed(2);
      M.markPreview(el);
      h.marked = el.getAttribute('data-drishti-preview') === 'true' && el.textContent.indexOf('Preview') > 0;
      h.usesWorker = runner.usesWorker();
      h.same = h.mismatches.length === 0;
      document.getElementById('status').textContent = (h.same ? 'Same answers' : 'Different answers: ' + h.mismatches.join(', ')) + (h.usesWorker ? ' (worker)' : ' (page thread)');
      h.ready = true;
    })
    .catch((e) => { h.error = String((e && e.message) || e); h.ready = true; });
}());
