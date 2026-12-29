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
/* The gallery's demo of drishti-math: a small what-if over a made-up daily P&L sample. The person shifts and scales the sample and picks a
   probability and a quantile rule; the page shows the sample's moments, its empirical quantile and the quantile of a normal fit beside each
   other, every figure labelled Preview (computed in the browser; an official figure is the server's). */
(function (root) {
  'use strict';
  const NS = (root.Drishti = root.Drishti || {});
  const GAL = (NS.gallery = NS.gallery || {});
  const demos = (GAL.demos = GAL.demos || []);

  /** 250 made-up daily P&L values in thousands, deterministic: a slow wave, a little skew, two bad days. */
  function sample() {
    const out = new Float64Array(250);
    let s = 7;
    for (let i = 0; i < out.length; i++) {
      s = (s * 16807) % 2147483647;
      const u = s / 2147483647 - 0.5;
      out[i] = 40 * Math.sin(i / 9) * 0.3 + 55 * u + (u > 0.45 ? 60 : 0);
    }
    out[40] = -210; out[171] = -180;
    return out;
  }

  demos.push({
    id: 'math-what-if', library: 'drishti-math', title: 'Maths in the browser: a what-if on a P&L sample', about: 'drishti_math-stats.js', kind: 'function',
    types: [], events: [], keys: [], sutra: () => null,
    summary: 'Moments, an empirical quantile under a named rule and the quantile of a normal fit of a made-up P&L sample, computed in the browser as the person changes the inputs. Every figure is a preview with the word Preview beside it: an official figure is the server\'s.',
    extra: [{ name: 'shift', control: { kind: 'number' }, desc: 'Added to every value (thousands).' },
      { name: 'scale', control: { kind: 'select', values: ['0.5', '1', '1.5', '2'] }, desc: 'Every value multiplied by it (before the shift).' },
      { name: 'p', control: { kind: 'select', values: ['0.01', '0.025', '0.05', '0.1'] }, desc: 'The probability of the lower quantile.' },
      { name: 'rule', control: { kind: 'select', values: ['R1', 'R4', 'R6', 'R7', 'R8'] }, desc: 'The quantile rule (Hyndman and Fan), named as on the server.' }],
    values: { shift: 0, scale: '1', p: '0.01', rule: 'R7' },
    examples: [{ title: 'The sample as it is', values: {} }, { title: 'Twice the size, R1 (the k-th worst value)', values: { scale: '2', rule: 'R1' } },
      { title: 'Shifted up by 20, 5%', values: { shift: 20, p: '0.05' } }],
    mount: function (host, values, ctx) {
      const M = ctx.E.math, doc = host.ownerDocument;
      const base = sample(), k = Number(values.scale) || 1, shift = Number(values.shift) || 0, p = Number(values.p) || 0.01;
      const x = base.map((v) => v * k + shift);
      const s = M.summary(x), q = M.quantile(x, p, values.rule), fit = M.normal(s.mean, Math.sqrt(s.sampleVariance)).quantile(p);
      const box = doc.createElement('div');
      box.className = 'gx-fn';
      const table = doc.createElement('table');
      const cap = doc.createElement('caption');
      cap.textContent = 'A made-up daily P&L sample of ' + s.count + ' days (thousands)';
      table.appendChild(cap);
      const fmt = (v) => (Math.round(v * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const rows = [['Mean', s.mean], ['Standard deviation (ddof 1)', Math.sqrt(s.sampleVariance)], ['Skewness (SAMPLE)', s.sampleSkewness], ['Excess kurtosis (SAMPLE)', s.sampleExcessKurtosis],
        ['Quantile ' + p + ' (' + values.rule + ')', q], ['Quantile ' + p + ' of a normal fit', fit]];
      rows.forEach((r) => {
        const tr = doc.createElement('tr'), th = doc.createElement('th'), td = doc.createElement('td');
        th.scope = 'row'; th.textContent = r[0];
        const val = doc.createElement('span'); val.textContent = fmt(r[1]);
        td.appendChild(val); M.markPreview(td);
        tr.appendChild(th); tr.appendChild(td); table.appendChild(tr);
      });
      box.appendChild(table);
      host.appendChild(box);
      ctx.log('computed', 'quantile ' + fmt(q));
      return { target: box, element: box, ready: Promise.resolve(), destroy: () => box.remove() };
    },
    code: () => ({ js: "const M = Drishti.elements.math;\nconst s = M.summary(pnl);                         // every argument named: no defaults\nconst q = M.quantile(pnl, 0.01, 'R7');\nconst fit = M.normal(s.mean, Math.sqrt(s.sampleVariance)).quantile(0.01);\ncell.textContent = q.toFixed(2);\nM.markPreview(cell);                               // the word Preview: an official figure is the server's\n\n// large arrays off the page's thread (worker-src 'self'):\nconst runner = new M.MathRunner();\nconst qs = await runner.run('quantiles', [pnl, [0.01, 0.05], 'R7']);" })
  });
}(typeof window !== 'undefined' ? window : globalThis));
