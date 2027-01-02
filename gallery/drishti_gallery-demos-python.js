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
/* The gallery's demo of drishti-python (preview): the caller's side of a Python preview. The page asks the runner first; the gallery sets no
   runtime (a host sets it, with its worker policy, only when elements.python.enabled is on), so the runner answers 'unavailable' at once and
   the page falls back to drishti-math's twin, as every caller does. The figure is labelled Preview either way, and the panel says which one
   answered and why. */
(function (root) {
  'use strict';
  const NS = (root.Drishti = root.Drishti || {});
  const GAL = (NS.gallery = NS.gallery || {});
  const demos = (GAL.demos = GAL.demos || []);

  const fallback = function (box, data, options) {
    const P = Drishti.elements.python, M = Drishti.elements.math;
    const x = Float64Array.from(data.pnl);
    const table = document.createElement('table');
    table.appendChild(document.createElement('caption')).textContent = 'Quantile ' + options.p + ' (' + options.rule + ') of a made-up daily P&L sample';
    const row = (label, value) => {
      const tr = table.appendChild(document.createElement('tr'));
      const th = tr.appendChild(document.createElement('th'));
      th.scope = 'row'; th.textContent = label;
      const td = tr.appendChild(document.createElement('td'));
      td.textContent = value;
      return td;
    };
    const figure = row('Quantile', '…');
    const who = row('Answered by', '…');
    const state = row('Python runner', '…');
    box.appendChild(table);
    // the host's part: no runtime on this page (a host passes runtimeBase, the function table and the worker's address)
    const py = new P.PythonRunner({ functions: options.functions });
    py.call('sample.quantile', { x, p: options.p, rule: options.rule }).then((r) => {
      figure.textContent = r.value.toFixed(2); who.textContent = 'Python (' + r.runtime + ')';
    }, (e) => {
      figure.textContent = M.quantile(x, options.p, options.rule).toFixed(2);
      who.textContent = 'drishti-math, the JavaScript twin';
      state.textContent = e.code === 'unavailable' ? py.why : e.message;
    }).then(() => { if (state.textContent === '…') { state.textContent = py.state; } M.markPreview(figure); });
    return { destroy: () => { py.dispose(); table.remove(); } };
  };

  const FUNCTIONS = [{ name: 'sample.quantile', url: '/tests/elements/python-functions/quantiles.py', sha256: '0'.repeat(64), packages: ['numpy'],
    in: { x: 'float64[]', p: 'number', rule: 'string' }, out: 'number', timeoutMs: 5000, mirrors: 'drishti-math:quantile' }];
  const example = (id, title, words, options) => ({ id, title, words, height: 220, data: ['pnl-daily'], component: 'drishti-python#PythonRunner', options: Object.assign({ functions: FUNCTIONS }, options), create: fallback });

  demos.push({
    id: 'python-fallback', library: 'drishti-python', title: 'Python in the browser (preview): the caller\'s fallback', about: 'drishti_python-runner.js', types: [], events: [], keys: [],
    summary: 'A page asks the Python runner for a quantile of a made-up P&L sample. Here no runtime is set (a host turns Python on and serves the runtime), so the runner says unavailable at once and the page answers with drishti-math\'s twin: the same definition, the same figure. Either way the figure is a preview.',
    examples: [example('python-fallback-1', 'The 1 percent quantile', 'Rule R7, as NumPy and R by default.', { p: 0.01, rule: 'R7' }),
      example('python-fallback-worst', 'The k-th worst day', 'Rule R1 takes an observed value rather than interpolating.', { p: 0.01, rule: 'R1' })]
  });

  // the element (drishti-python-element): the host's part is set here without a runtime, so a run says why and raises drishti:error
  const log = function (detail) { console.log(detail); };
  demos.push({
    id: 'python-runner', library: 'drishti-python-element', title: 'Python in the browser (preview): one function as an element', about: 'drishti_python-element.js', types: [], keys: [],
    summary: 'One declared Python function with a Run button: the answer is marked Preview. The gallery sets no runtime, so a run answers that Python is not available here.',
    domEvents: ['result', 'error'],
    examples: [
      { id: 'python-runner', title: 'A quantile behind a button', words: 'The host sets the function table and the arguments; press Run. With a runtime the answer is shown with the Preview mark.', height: 120,
        element: { tag: 'drishti-python-runner', attrs: { function: 'sample.quantile', label: 'Run the quantile' }, props: { host: { functions: FUNCTIONS } }, on: { result: log, error: log } },
        after: function (el) { el.args = { x: new Float64Array([-12, 4, 7, -3, 9]), p: 0.01, rule: 'R7' }; } }
    ]
  });
}(typeof window !== 'undefined' ? window : globalThis));
