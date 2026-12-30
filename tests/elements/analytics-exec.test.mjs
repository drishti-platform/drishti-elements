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
/* drishti-analytics (preview), part 2: the executor. On the vendored kernel file: a 3 000-row Arrow table (several batches, a dictionary column, nulls,
   a matrix) against the answers pyarrow.compute gives (tests/elements/analytics/make_answers.py; counts and keys exact, sums within 1e-10 of the sum of
   magnitudes), and small tables against answers written by hand: sorts, filtered row windows, keys of several columns, pivots, windows,
   minimum, maximum and variance; what a plan asks beyond the preview is refused in words, and kinds by name. And the scratch bound: the instance's measured growth stays within what the executor checks before a run. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { A, workerScope, kernelBytes, fixture, rowsOf } from './analytics/support.mjs';
import { checkPlan } from '../../elements/drishti-analytics/src/drishti_index.js';
import { Kernel, compileKernel } from '../../elements/drishti-analytics/src/drishti_analytics-engine.js';
import { tableFromArrow, tableFromColumns, capsOf } from '../../elements/drishti-analytics/src/drishti_analytics-engine.js';
import { execute, scratchBytes } from '../../elements/drishti-analytics/src/drishti_analytics-engine.js';
import { writeAnswer } from '../../elements/drishti-analytics/src/drishti_analytics-engine.js';

workerScope();
const file = await compileKernel(kernelBytes());
const caps = capsOf({});
const PY = fixture('pyarrow-answers.json', true);

/** Runs a plan and gives the answer's rows (through the Arrow writer and reader, as the page gets them) and its metadata form. */
function run(t, K, plan) { const ans = execute(t, checkPlan(plan), K); return { rows: rowsOf(writeAnswer(A, ans, { form: ans.form })), ans: ans }; }
const near = (a, b, scale, what) => assert.ok(Math.abs(a - b) <= 1e-10 * Math.max(1, scale), what + ': ' + a + ' vs ' + b);
const refused = (fn, c, words) => { try { fn(); } catch (e) { assert.equal(e.code, c, e.message); if (words) { assert.match(e.message, words); } return; } assert.fail('not refused'); };

async function sample() {
  const K = await Kernel.create(file), t = tableFromArrow(K, A, fixture('sample.arrow'), caps);
  return { t: t, K: K };
}

test('executor on the kernel file: an Arrow table of several batches is held by kind', async () => {
  const { t } = await sample();
  assert.equal(t.rows, PY.rows);
  assert.deepEqual(t.names.map((n) => t.cols.get(n).kind), ['text', 'text', 'text', 'f64', 'f64', 'f64', 'bool', 'matrix']);
  assert.equal(t.cols.get('desk').words.length, 4);
  assert.equal(t.cols.get('book').words.length, 12);                                   // a dictionary column's words, once
  assert.ok(t.cols.get('mtm').validity && !t.cols.get('qty').validity);
  assert.equal(t.cols.get('pnl').width, 8);
});

test('executor on the kernel file: figures, a filtered figure and groups equal pyarrow\'s', async () => {
  const { t, K } = await sample(), S = PY.scalars;
  const s = run(t, K, { v: 1, aggregates: [{ as: 'sum', op: 'sum', col: 'mtm' }, { as: 'count', op: 'count', col: 'mtm' }, { as: 'rows', op: 'count' }, { as: 'mean', op: 'mean', col: 'mtm' }, { as: 'q90', op: 'quantile', col: 'mtm', p: 0.9 }] }).rows[0];
  near(s.sum, S.sum, S.abs, 'sum'); assert.equal(s.count, S.count); assert.equal(s.rows, S.rows); near(s.mean, S.mean, S.abs / S.count, 'mean'); near(s.q90, S.q90, Math.abs(S.q90), 'q90');
  const fx = run(t, K, { v: 1, filter: { col: 'desk', eq: 'FX' }, aggregates: [{ as: 'sum', op: 'sum', col: 'mtm' }, { as: 'n', op: 'count' }] }).rows[0];
  near(fx.sum, PY.fx.sum, S.abs, 'FX sum'); assert.equal(fx.n, PY.fx.count);
  assert.equal(run(t, K, { v: 1, filter: { col: 'mtm', between: [-100000, 100000] }, aggregates: [{ as: 'n', op: 'count' }] }).rows[0].n, PY.near.count);
  const g = run(t, K, { v: 1, groupBy: ['desk'], aggregates: [{ as: 'sum', op: 'sum', col: 'mtm' }, { as: 'cnt', op: 'count', col: 'mtm' }, { as: 'mean', op: 'mean', col: 'mtm' }, { as: 'mw', op: 'wsum', col: 'mtm', weight: 'w' }, { as: 'n', op: 'count' }] });
  assert.deepEqual(g.rows.map((r) => String(r.desk)).sort(), Object.keys(PY.byDesk).sort());
  g.rows.forEach((r) => {
    const e = PY.byDesk[r.desk === null ? 'null' : r.desk];
    near(r.sum, e.mtm_sum, S.abs, 'sum ' + r.desk); assert.equal(r.cnt, e.mtm_count); near(r.mean, e.mtm_mean, S.abs / e.mtm_count, 'mean ' + r.desk); near(r.mw, e.mw_sum, 2 * S.abs, 'wsum ' + r.desk); assert.equal(r.n, e.qty_count);
  });
  const f = run(t, K, { v: 1, groupBy: ['flag'], aggregates: [{ as: 'q', op: 'sum', col: 'qty' }, { as: 'n', op: 'count' }] });
  f.rows.forEach((r) => { const e = PY.byFlag[r.flag === null ? 'null' : String(r.flag)]; assert.equal(r.q, e.qty_sum); assert.equal(r.n, e.qty_count); });
  const b = run(t, K, { v: 1, groupBy: ['book'], aggregates: [{ as: 'q', op: 'sum', col: 'qty' }] });
  assert.equal(b.rows.length, 12);
  b.rows.forEach((r) => assert.equal(r.q, PY.byBook[r.book].qty_sum));
});

test('executor on the kernel file: the summed vector of a matrix, with a drop what-if, equals numpy\'s; tail equals the kernel called directly; preview set', async () => {
  const { t, K } = await sample();
  const all = run(t, K, { v: 1, aggregates: [{ as: 'v', op: 'vsum', matrix: 'pnl' }] });
  all.rows[0].v.forEach((x, j) => near(x, PY.vsum[j], 3e6, 'vsum ' + j));
  assert.equal(all.ans.preview, true);
  const kept = run(t, K, { v: 1, whatIf: { matrix: 'pnl', drop: { col: 'desk', in: ['Credit'] } }, aggregates: [{ as: 'v', op: 'vsum', matrix: 'pnl' }, { as: 't', op: 'tail', matrix: 'pnl', level: 0.75 }] }).rows[0];
  kept.v.forEach((x, j) => near(x, PY.vsumKept[j], 3e6, 'kept ' + j));
  const direct = K.call('tail', { pnl: Float64Array.from(kept.v), confidence: 0.75 });
  assert.deepEqual([kept['t|kth'], kept['t|interpolated'], kept['t|mean_kth'], kept['t|mean_fractional']], [direct.kth, direct.interpolated, direct.mean_kth, direct.mean_fractional]);
  refused(() => execute(t, checkPlan({ v: 1, filter: { col: 'desk', eq: 'FX' }, whatIf: { matrix: 'pnl', scale: [{ where: { col: 'desk', eq: 'FX' }, by: 0.5 }] }, aggregates: [{ as: 'v', op: 'vsum', matrix: 'pnl' }] }), K), 'AN-422', /scaled what-if beside a filter/);
  refused(() => execute(t, checkPlan({ v: 1, filter: { col: 'desk', eq: 'FX' }, groupBy: ['desk'], aggregates: [{ as: 'v', op: 'vsum', matrix: 'pnl' }] }), K), 'AN-422', /matrix_group_sum takes every row/);
});

test('executor on the kernel file: a scaled what-if (a factor per word, looked up by code) equals the rows scaled by hand', async () => {
  const { t, K } = await sample();
  const scaled = run(t, K, { v: 1, whatIf: { matrix: 'pnl', scale: [{ where: { col: 'desk', eq: 'FX' }, by: 0.5 }], drop: { col: 'desk', in: ['Credit'] } }, aggregates: [{ as: 'v', op: 'vsum', matrix: 'pnl' }] }).rows[0].v;
  const fx = run(t, K, { v: 1, whatIf: { matrix: 'pnl', drop: { col: 'desk', in: ['FX', 'Credit'] } }, aggregates: [{ as: 'v', op: 'vsum', matrix: 'pnl' }] }).rows[0].v;
  const kept = PY.vsumKept;
  scaled.forEach((x, j) => near(x, fx[j] + 0.5 * (kept[j] - fx[j]), 3e6, 'scaled ' + j));
});

test('executor on the kernel file: small tables against hand answers (nulls never pass; a window of rows; the histogram)', async () => {
  const K = await Kernel.create(file);
  const t = tableFromColumns(K, { d: ['a', 'b', 'a', null, 'c', 'b'], x: Float64Array.of(1, 2, 3, 4, 5, 6), f: [true, false, null, true, true, false] }, caps);
  assert.deepEqual(run(t, K, { v: 1, filter: { col: 'd', ne: 'a' }, aggregates: [{ as: 's', op: 'sum', col: 'x' }] }).rows, [{ s: 2 + 5 + 6 }]);       // the missing word does not pass ne
  assert.deepEqual(run(t, K, { v: 1, filter: { col: 'd', present: false }, aggregates: [{ as: 's', op: 'sum', col: 'x' }] }).rows, [{ s: 4 }]);
  assert.deepEqual(run(t, K, { v: 1, filter: { col: 'd', in: ['c', null] }, aggregates: [{ as: 's', op: 'sum', col: 'x' }] }).rows, [{ s: 9 }]);
  assert.deepEqual(run(t, K, { v: 1, filter: { col: 'd', contains: 'B' }, aggregates: [{ as: 'n', op: 'count' }] }).rows, [{ n: 2 }]);              // contains folds case
  assert.deepEqual(run(t, K, { v: 1, filter: { col: 'f', eq: true }, aggregates: [{ as: 's', op: 'sum', col: 'x' }] }).rows, [{ s: 10 }]);
  assert.deepEqual(run(t, K, { v: 1, filter: { col: 'x', ge: 5 }, aggregates: [{ as: 'n', op: 'count' }, { as: 'm', op: 'mean', col: 'x' }] }).rows, [{ n: 2, m: 5.5 }]);
  assert.deepEqual(run(t, K, { v: 1, select: ['x', 'd'], limit: { offset: 2, rows: 3 } }).rows, [{ x: 3, d: 'a' }, { x: 4, d: null }, { x: 5, d: 'c' }]);
  const w = run(t, K, { v: 1, limit: { offset: 4, rows: 10 } });
  assert.deepEqual(w.rows, [{ d: 'c', x: 5, f: true }, { d: 'b', x: 6, f: false }]);
  assert.equal(w.ans.total, 6);
  assert.deepEqual(run(t, K, { v: 1, aggregates: [{ as: 'h', op: 'hist', col: 'x', bins: 2, lo: 0, hi: 6 }] }).rows, [{ 'h|counts': [2, 4], 'h|edges': [0, 3, 6], 'h|outside': 0 }]);
  const g = run(t, K, { v: 1, groupBy: ['d'], aggregates: [{ as: 'n', op: 'count' }] });
  assert.deepEqual(g.rows, [{ d: 'a', n: 2 }, { d: 'b', n: 2 }, { d: 'c', n: 1 }, { d: null, n: 1 }]);
});

test('executor on the kernel file: what the preview lacks is refused in words, and kinds are refused by name', async () => {
  const K = await Kernel.create(file);
  const t = tableFromColumns(K, { d: ['a', 'b'], x: Float64Array.of(1, 2), i: BigInt64Array.of(1n, 2n) }, caps);
  const go = (plan) => () => execute(t, checkPlan(plan), K);
  refused(go({ v: 1, sort: [{ col: 'i' }] }), 'AN-422', /sorting is not defined for i, a 64-bit integer/);
  refused(go({ v: 1, window: [{ as: 'a', op: 'cumsum', col: 'x', orderBy: [{ col: 'x' }] }, { as: 'b', op: 'cumsum', col: 'x', orderBy: [{ col: 'd' }] }] }), 'AN-422', /different orderBy/);
  refused(go({ v: 1, pivot: { rows: ['d'], columns: ['d'], values: [{ op: 'min', col: 'x' }] } }), 'AN-422', /pivot value of min/);
  refused(go({ v: 1, filter: { col: 'd', lt: 3 }, aggregates: [{ op: 'count' }] }), 'AN-422', /lt is not defined for d, a text column/);
  refused(go({ v: 1, filter: { col: 'i', gt: 0 }, aggregates: [{ op: 'count' }] }), 'AN-422', /64-bit integer/);
  refused(go({ v: 1, groupBy: ['x'], aggregates: [{ op: 'count' }] }), 'AN-422', /grouping by the number column x is refused/);
  refused(go({ v: 1, aggregates: [{ op: 'sum', col: 'nope' }] }), 'AN-404', /no column nope/);
  refused(go({ v: 1, aggregates: [{ op: 'sum', col: 'd' }] }), 'AN-422', /text column/);
});

test('executor on the kernel file: sorts (text by rank, nulls last), filtered and sorted row windows, top-k', async () => {
  const K = await Kernel.create(file);
  const t = tableFromColumns(K, { d: ['b', 'a', null, 'c', 'a', 'b'], x: Float64Array.of(3, 1, 2, 5, 4, 6) }, caps);
  assert.deepEqual(run(t, K, { v: 1, sort: [{ col: 'd' }, { col: 'x', dir: 'desc' }] }).rows.map((r) => r.x), [4, 1, 6, 3, 5, 2]);
  assert.deepEqual(run(t, K, { v: 1, sort: [{ col: 'd', nulls: 'first' }] }).rows.map((r) => r.d), [null, 'a', 'a', 'b', 'b', 'c']);
  assert.deepEqual(run(t, K, { v: 1, filter: { col: 'x', gt: 2 }, sort: [{ col: 'x', dir: 'desc' }], limit: { rows: 2 } }).rows, [{ d: 'b', x: 6 }, { d: 'c', x: 5 }]);
  const r = run(t, K, { v: 1, filter: { and: [{ col: 'x', gt: 1 }, { not: { col: 'd', eq: 'b' } }] } });
  assert.deepEqual(r.rows.map((y) => y.x), [2, 5, 4]);
  assert.equal(r.ans.total, 3);
  assert.deepEqual(run(t, K, { v: 1, groupBy: ['d'], aggregates: [{ as: 's', op: 'sum', col: 'x' }], sort: [{ col: 's', dir: 'desc' }], limit: { rows: 2 } }).rows, [{ d: 'b', s: 9 }, { d: 'a', s: 5 }]);   // a before c: a stable sort keeps the first-seen order of ties
  assert.deepEqual(run(t, K, { v: 1, aggregates: [{ as: 'lo', op: 'min', col: 'x' }, { as: 'hi', op: 'max', col: 'x' }, { as: 'v', op: 'var', col: 'x' }] }).rows, [{ lo: 1, hi: 6, v: 3.5 }]);
  assert.deepEqual(run(t, K, { v: 1, filter: { col: 'd', eq: 'a' }, aggregates: [{ as: 'q', op: 'quantile', col: 'x', p: 0.5 }] }).rows, [{ q: 2.5 }]);
});

test('executor on the kernel file: groups of two keys, a pivot, group minimum and maximum, windows over an order', async () => {
  const K = await Kernel.create(file);
  const t = tableFromColumns(K, { d: ['x', 'x', 'y', 'y', 'x'], c: ['USD', 'CAD', 'USD', 'USD', 'USD'], v: Float64Array.of(1, 2, 3, 4, 5), day: Float64Array.of(5, 4, 3, 2, 1) }, caps);
  const g = run(t, K, { v: 1, groupBy: ['d', 'c'], aggregates: [{ as: 's', op: 'sum', col: 'v' }, { as: 'lo', op: 'min', col: 'v' }, { as: 'hi', op: 'max', col: 'v' }], sort: [{ col: 'd' }, { col: 'c' }] });
  assert.deepEqual(g.rows, [{ d: 'x', c: 'CAD', s: 2, lo: 2, hi: 2 }, { d: 'x', c: 'USD', s: 6, lo: 1, hi: 5 }, { d: 'y', c: 'USD', s: 7, lo: 3, hi: 4 }]);
  const p = run(t, K, { v: 1, pivot: { rows: ['d'], columns: ['c'], values: [{ as: 's', op: 'sum', col: 'v' }, { as: 'n', op: 'count' }] } });
  assert.deepEqual(p.rows, [{ d: 'x', 's|CAD': 2, 's|USD': 6, 'n|CAD': 1, 'n|USD': 2 }, { d: 'y', 's|CAD': NaN, 's|USD': 7, 'n|CAD': 0, 'n|USD': 2 }]);
  assert.deepEqual(p.ans.pivotColumns, ['s|CAD', 's|USD', 'n|CAD', 'n|USD']);
  const w = run(t, K, { v: 1, window: [{ as: 'cum', op: 'cumsum', col: 'v', orderBy: [{ col: 'day' }] }, { as: 'd1', op: 'diff', col: 'v', orderBy: [{ col: 'day' }] }], select: ['day', 'v', 'cum', 'd1'] });
  assert.deepEqual(w.rows.map((r) => [r.day, r.cum]), [[1, 5], [2, 9], [3, 12], [4, 14], [5, 15]]);
  assert.deepEqual(w.rows.map((r) => r.d1).slice(1), [-1, -1, -1, -1]);
  const part = run(t, K, { v: 1, window: [{ as: 'cum', op: 'cumsum', col: 'v', partitionBy: ['d'] }], select: ['d', 'cum'] });
  assert.deepEqual(part.rows.map((r) => r.cum), [1, 3, 3, 7, 8]);
});

test('scratch: every operation\'s measured growth of the instance stays within the bound checked before it runs', async () => {
  const n = 200000, K0 = await Kernel.create(file), K = K0;   // K0: the instance whose memory is measured
  const d = Array.from({ length: n }, (_, i) => 'k' + (i % 50)), x = Float64Array.from({ length: n }, (_, i) => ((i * 7919) % 1000) - 500);
  const t = tableFromColumns(K, { d: d, x: x, e: Array.from({ length: n }, (_, i) => (i % 3 ? 'p' : 'q')) }, caps);
  const plans = [{ v: 1, filter: { col: 'x', gt: 0 }, aggregates: [{ op: 'sum', col: 'x' }] }, { v: 1, groupBy: ['d'], aggregates: [{ op: 'sum', col: 'x' }, { op: 'count' }] },
    { v: 1, filter: { col: 'd', in: ['k1', 'k2'] }, aggregates: [{ op: 'count' }] }, { v: 1, aggregates: [{ op: 'quantile', col: 'x', p: 0.9 }] }, { v: 1, limit: { offset: 1000, rows: 1000 } },
    { v: 1, sort: [{ col: 'x' }], limit: { rows: 100 } }, { v: 1, groupBy: ['d', 'e'], aggregates: [{ op: 'sum', col: 'x' }] }, { v: 1, aggregates: [{ op: 'hist', col: 'x', bins: 64, lo: -500, hi: 500 }] }];
  for (const plan of plans) {
    const before = K0.memoryBytes, cp = checkPlan(plan);
    execute(t, cp, K);
    assert.ok(K0.memoryBytes - before <= scratchBytes(t, cp), JSON.stringify(plan) + ': grew ' + (K0.memoryBytes - before) + ' > ' + scratchBytes(t, cp));
  }
});
