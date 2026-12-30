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
/* drishti-analytics (preview), part 4: the grid's and the chart's sources over a worker table (AN-E). A fake runner (the executor on the AN-K
   stand-in, through the Arrow writer and drishti-data-core's reader, as the worker answers) feeds analyticsSource; each RowRequest is answered against
   memorySource on the same 2 000 rows: the same rows in the same order, the same counts, the same group members and figures. Also: the mapping of a
   request to a plan case by case, a filter with no plan form refused (AN-422, which the grid shows), a granted table refused, no runQuery and no pivot
   worker, and chartFeed giving a chart its {columns, values} data and stopping. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { A, workerScope, kernelBytes } from './analytics/support.mjs';
import * as D from '../../elements/drishti-data-core/src/drishti_index.js';
import { checkPlan } from '../../elements/drishti-analytics/src/drishti_index.js';
import { Kernel, compileKernel } from '../../elements/drishti-analytics/src/drishti_analytics-engine.js';
import { tableFromColumns, capsOf } from '../../elements/drishti-analytics/src/drishti_analytics-engine.js';
import { execute } from '../../elements/drishti-analytics/src/drishti_analytics-engine.js';
import { writeAnswer } from '../../elements/drishti-analytics/src/drishti_analytics-engine.js';
import { analyticsSource, chartFeed, planOf, planFilter } from '../../elements/drishti-analytics/src/drishti_index.js';
import { pivotLocal, PivotState } from '../../elements/drishti-grid-model/src/drishti_index.js';
import { analyticsPivot } from '../../elements/drishti-analytics/src/drishti_analytics-pivot.js';

workerScope();
const N = 2000;
function gen() {
  let s = 20261229;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const DESK = ['Rates', 'Credit', 'Fx', 'Equities'], CCY = ['usd', 'eur', 'jpy'], NAME = ['alpha', 'bravo', 'charlie', 'delta', 'echo', 'foxtrot', 'golf'];
  return Array.from({ length: N }, (_, i) => ({ id: 'r' + String(i).padStart(4, '0'), desk: DESK[Math.floor(rnd() * 4)], ccy: CCY[Math.floor(rnd() * 3)],
    name: NAME[Math.floor(rnd() * 7)] + ' ' + NAME[Math.floor(rnd() * 7)], qty: Math.floor(rnd() * 40) - 20, px: Math.round(rnd() * 1e6) }));
}
const ROWS = gen();
const K = await Kernel.create(await compileKernel(kernelBytes()));
const cols = { id: ROWS.map((r) => r.id), desk: ROWS.map((r) => r.desk), ccy: ROWS.map((r) => r.ccy), name: ROWS.map((r) => r.name), qty: Float64Array.from(ROWS, (r) => r.qty), px: Float64Array.from(ROWS, (r) => r.px) };
const held = tableFromColumns(K, cols, capsOf({}));
const TABLE = { id: 't1', origin: 'page', columns: held.names.map((n) => ({ name: n, kind: held.cols.get(n).kind })) };
const plans = [];
const fakeRunner = { async query(t, plan) {
  plans.push(plan);
  const ans = execute(held, checkPlan(plan), K);
  return { table: await D.streamTable(writeAnswer(A, ans, { total: ans.total }), { Arrow: A }), meta: { total: ans.total, form: ans.form } };
} };

const mem = D.memorySource(ROWS, { columns: ['id', 'desk', 'ccy', 'name'].map((k) => ({ id: k, field: k })) });
const src = analyticsSource(fakeRunner, TABLE);
const same = async (req, what) => {
  const a = await src.getRows(req), b = await mem.getRows(req);
  assert.equal(a.rowCount, b.rowCount, what + ': count');
  const pick = (r) => Object.fromEntries(Object.keys(b.rows[0] || {}).filter((k) => k !== '$i').map((k) => [k, r[k]]));
  assert.deepEqual(a.rows.map(pick), b.rows.map(pick), what);
};

test('AN-E: leaf rows, sorted, filtered, windowed, equal memorySource\'s', async () => {
  await same({ startRow: 0, endRow: 50 }, 'first window');
  await same({ startRow: 1950, endRow: 2100 }, 'last window');
  await same({ startRow: 0, endRow: 100, sortModel: [{ colId: 'desk', sort: 'asc' }, { colId: 'px', sort: 'desc' }] }, 'two keys');
  await same({ startRow: 100, endRow: 200, sortModel: [{ colId: 'name', sort: 'desc' }, { colId: 'id', sort: 'asc' }] }, 'text desc');
  await same({ startRow: 0, endRow: 100, filterModel: { desk: { type: 'set', values: ['Rates', 'Fx'] }, qty: { type: 'number', op: 'between', value: -5, valueTo: 5 } } }, 'set and between');
  await same({ startRow: 0, endRow: 100, filterModel: { qty: { type: 'number', op: 'gte', value: 10 }, px: { type: 'number', op: 'lt', value: 500000 } }, sortModel: [{ colId: 'px', sort: 'asc' }] }, 'numbers');
  await same({ startRow: 0, endRow: 100, filterModel: { name: { type: 'text', op: 'contains', value: 'ALPHA' } } }, 'contains folds case');
  await same({ startRow: 0, endRow: 100, filterModel: { name: { type: 'text', op: 'startsWith', value: 'echo' } } }, 'startsWith');
  await same({ startRow: 0, endRow: 100, filterModel: { desk: { type: 'set', excluded: ['Credit'] } } }, 'set excluded');
  await same({ startRow: 0, endRow: 100, filterModel: { qty: { type: 'compound', join: 'or', conditions: [{ type: 'number', op: 'lt', value: -15 }, { type: 'number', op: 'gt', value: 15 }] } } }, 'compound or');
  await same({ startRow: 0, endRow: 100, quickFilter: 'rates delta' }, 'quick filter');
});

test('AN-E: group levels (members, counts, figures) equal memorySource\'s', async () => {
  await same({ startRow: 0, endRow: 100, rowGroupCols: ['desk'], valueCols: [{ colId: 'px', agg: 'sum' }, { colId: 'qty', agg: 'sum' }] }, 'top level');
  await same({ startRow: 0, endRow: 100, rowGroupCols: ['desk', 'ccy'], groupKeys: ['Fx'], valueCols: [{ colId: 'px', agg: 'sum' }] }, 'second level');
  await same({ startRow: 0, endRow: 100, rowGroupCols: ['desk', 'ccy'], groupKeys: ['Fx', 'eur'], sortModel: [{ colId: 'px', sort: 'desc' }] }, 'leaves of a group');
  await same({ startRow: 0, endRow: 100, rowGroupCols: ['desk'], valueCols: [{ colId: 'px', agg: 'sum' }], sortModel: [{ colId: 'px', sort: 'desc' }], filterModel: { ccy: { type: 'set', values: ['usd'] } } }, 'groups by figure');
});

test('AN-E: a request as a plan, case by case; a filter with no plan form is refused; a granted table is refused', () => {
  assert.deepEqual(planOf({ startRow: 10, endRow: 30, sortModel: [{ colId: 'px', sort: 'desc' }] }, TABLE).plan, { v: 1, sort: [{ col: 'px', dir: 'desc' }], limit: { offset: 10, rows: 20 } });
  assert.deepEqual(planOf({ rowGroupCols: ['desk'], valueCols: [{ colId: 'px', agg: 'avg' }] }, TABLE).plan,
    { v: 1, groupBy: ['desk'], aggregates: [{ as: 'childCount', op: 'count' }, { as: 'px', op: 'mean', col: 'px' }], sort: [{ col: 'desk', dir: 'asc' }], limit: { offset: 0, rows: 100 } });
  assert.deepEqual(planFilter('d', { type: 'blank', op: 'blank' }), { col: 'd', present: false });
  assert.deepEqual(planFilter('q', { type: 'number', op: 'notEquals', value: '3' }), { col: 'q', ne: 3 });
  assert.deepEqual(planOf({ quickFilter: 'a' }, TABLE).plan.filter, { or: ['id', 'desk', 'ccy', 'name'].map((c) => ({ col: c, contains: 'a' })) });
  for (const f of [{ type: 'text', op: 'endsWith', value: 'x' }, { type: 'text', op: 'notContains', value: 'x' }, { type: 'date', op: 'equals', value: '2026-01-01' }, { type: 'list', values: ['a'] }]) {
    assert.throws(() => planFilter('c', f), (e) => e.code === 'AN-422', JSON.stringify(f));
  }
  assert.throws(() => planOf({ rowGroupCols: ['desk'], valueCols: [{ colId: 'px', agg: 'first' }] }, TABLE), (e) => e.code === 'AN-422');
  assert.throws(() => analyticsSource(fakeRunner, Object.assign({}, TABLE, { origin: 'granted' })), (e) => e.code === 'AN-409');
  assert.deepEqual(src.capabilities, { sort: true, filter: true, group: true, pivot: false, live: false });
});

test('AN-E: a refusal reaches the grid as a rejected request (its error state)', async () => {
  await assert.rejects(src.getRows({ startRow: 0, endRow: 10, filterModel: { name: { type: 'text', op: 'endsWith', value: 'a' } } }), (e) => e.code === 'AN-422');
});

test('AN-E: chartFeed gives the chart {columns, values} from a grouped plan, again on update, and stops', async () => {
  const set = [];
  const chart = { spec: { kind: 'bar', x: 'desk', y: 'px' }, setSpec(s) { this.spec = s; set.push(s); }, el: { isConnected: true } };
  const feed = chartFeed(fakeRunner, TABLE, { v: 1, groupBy: ['desk'], aggregates: [{ as: 'px', op: 'sum', col: 'px' }], sort: [{ col: 'desk' }] }, chart);
  await feed.ready;
  assert.deepEqual(chart.spec.data.columns, ['desk', 'px']);
  assert.deepEqual(chart.spec.data.values.map((v) => v[0]), ['Credit', 'Equities', 'Fx', 'Rates']);
  assert.equal(chart.spec.data.values.reduce((s, v) => s + v[1], 0), ROWS.reduce((s, r) => s + r.px, 0));
  assert.equal(chart.spec.kind, 'bar');
  await feed.update({ v: 1, groupBy: ['ccy'], aggregates: [{ as: 'n', op: 'count' }], sort: [{ col: 'ccy' }] });
  assert.deepEqual(chart.spec.data.values, [['eur', ROWS.filter((r) => r.ccy === 'eur').length], ['jpy', ROWS.filter((r) => r.ccy === 'jpy').length], ['usd', ROWS.filter((r) => r.ccy === 'usd').length]]);
  feed.stop();
  await feed.update({ v: 1, aggregates: [{ op: 'count' }] });
  assert.equal(set.length, 2);
  chart.el.isConnected = false;
  const again = chartFeed(fakeRunner, TABLE, { v: 1, aggregates: [{ op: 'count' }] }, chart);
  await again.ready;
  assert.equal(set.length, 2);                                                           // a chart that has left the page is not fed
});

test('pivot binding (P9): cells, totals, entries and member order equal the pivot component\'s own engine on 2 000 seeded rows', async () => {
  const pivot = analyticsPivot(fakeRunner, TABLE);
  const views = [
    { rows: ['desk'], columns: ['ccy'], values: [{ measure: 'sum(px)' }, { measure: 'count()' }, { measure: 'avg(qty)', as: 'Avg qty' }] },
    { rows: ['desk', 'ccy'], columns: [], values: [{ measure: 'min(qty)' }, { measure: 'max(px)' }, { measure: 'count(px)' }], expandTo: { rows: 2, columns: 1 }, subtotals: 'above' },
    { rows: ['ccy', 'desk'], columns: ['name'], values: [{ measure: 'sum(qty)' }], filters: { desk: { in: [], notIn: ['Fx'] } }, sort: { ccy: { by: 'sum(qty)', desc: true } },
      expanded: [{ axis: 'rows', path: [['ccy', 'eur']] }] },
    { rows: [], columns: ['desk'], values: [{ measure: 'sum(px)' }], filters: { ccy: { in: ['usd', 'jpy'], notIn: [] } } }
  ];
  await samePivots(pivot, ROWS, views);
  await assert.rejects(pivot({ view: { rows: ['desk'], values: [{ measure: 'var(99, 1d)' }] } }), (e) => e.code === 'AN-422' && /not in this preview pivot/.test(e.message));
  await assert.rejects(pivot({ view: { rows: ['desk'], values: [{ measure: 'sum(px)' }], top: { desk: { n: 2 } } } }), (e) => e.code === 'AN-422' && /top N/.test(e.message));
  await assert.rejects(pivot({ view: { rows: ['desk'], values: [{ measure: 'sum(px)', showAs: 'percentOfTotal' }] } }), (e) => e.code === 'AN-422' && /show as/.test(e.message));
  const ctl = new AbortController();
  ctl.abort();
  await assert.rejects(pivot({ view: { rows: ['desk'], values: [{ measure: 'sum(px)' }] } }, ctl.signal), (e) => e.name === 'AbortError');
  assert.throws(() => analyticsPivot(fakeRunner, Object.assign({}, TABLE, { origin: 'granted' })), (e) => e.code === 'AN-409');
});

test('pivot binding (P9): a missing and an empty word are one (blank) member, true/false members match, a number dimension is refused in words', async () => {
  const n = 600, d = [], b = [], x = new Float64Array(n), q = new Float64Array(n);
  for (let i = 0; i < n; i++) { d.push(i % 7 === 0 ? null : i % 11 === 0 ? '' : ['a', 'b', 'c'][i % 3]); b.push(i % 13 === 0 ? null : i % 2 === 0); x[i] = (i * 37) % 101 - 50; q[i] = i % 4; }
  const rows = d.map((_, i) => ({ d: d[i], b: b[i], x: x[i], q: q[i] }));
  const H = tableFromColumns(K, { d: d, b: b, x: x, q: q }, capsOf({}));
  const run = { async query(t, plan) { const ans = execute(H, checkPlan(plan), K); return { table: await D.streamTable(writeAnswer(A, ans, { total: ans.total }), { Arrow: A }), meta: { total: ans.total, form: ans.form } }; } };
  const T = { id: 't2', origin: 'page', columns: H.names.map((nm) => ({ name: nm, kind: H.cols.get(nm).kind })) };
  const pivot = analyticsPivot(run, T);
  await samePivots(pivot, rows, [
    { rows: ['d'], columns: ['b'], values: [{ measure: 'sum(x)' }, { measure: 'count()' }, { measure: 'avg(x)' }, { measure: 'min(x)' }, { measure: 'max(x)' }] },
    { rows: ['b', 'd'], columns: [], values: [{ measure: 'sum(x)' }], expandTo: { rows: 2, columns: 1 }, filters: { b: { in: ['true', '(blank)'], notIn: [] } } },
    { rows: ['d'], columns: [], values: [{ measure: 'count(x)' }], filters: { d: { in: [], notIn: ['(blank)'] } } }
  ]);
  await assert.rejects(pivot({ view: { rows: ['q'], values: [{ measure: 'sum(x)' }] } }), (e) => e.code === 'AN-422' && /grouping by the number column q/.test(e.message));
});

/** The adapter's answers equal pivotLocal's: entries, cell keys, members, coordinates, figures (sums within 1e-9), measures. */
async function samePivots(pivot, records, views) {
  for (const view of views) {
    const want = pivotLocal(records, view, { state: new PivotState(view) });
    const got = await pivot({ view: view });
    const what = JSON.stringify(view);
    assert.deepEqual(got.rows, want.rows, what + ' rows');
    assert.deepEqual(got.columns, want.columns, what + ' columns');
    assert.deepEqual(Object.keys(got.cells).sort(), Object.keys(want.cells).sort(), what + ' cell keys');
    for (const k of Object.keys(want.cells)) {
      const a = got.cells[k], b = want.cells[k];
      assert.equal(a.members, b.members, what + ' members ' + k);
      assert.deepEqual(a.coords, b.coords, what + ' coords ' + k);
      for (const m of Object.keys(b.values)) {
        const x = a.values[m], y = b.values[m];
        if (y === null || x === null) { assert.equal(x, y, what + ' ' + m + ' ' + k); } else { assert.ok(Math.abs(x - y) <= 1e-9 * Math.max(1, Math.abs(y)), what + ' ' + m + ' ' + k + ': ' + x + ' vs ' + y); }
      }
    }
    assert.deepEqual(got.measures, want.measures, what + ' measures');
  }
}
