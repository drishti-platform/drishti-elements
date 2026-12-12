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
/* Grid parity E11: the pivot on the columnar model, run in the data worker (the real worker module behind a message shim) or on the page's thread, with the
   same answer as the client model's to the bit; the order of the rows by one column of the pivot; the column totals before or after their members. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../elements/drishti-grid-model/src/drishti_index.js';
import * as D from '../../elements/drishti-data-core/src/drishti_index.js';
import '../../elements/drishti-grid-columnar/src/drishti_index.js';

const scope = { onmessage: null, postMessage: null };
globalThis.self = scope;
await import('../../elements/drishti-grid-columnar/drishti_pivot-worker.js');
class ShimWorker {
  constructor() {
    this.onmessage = null; this.onerror = null; this.dead = false;
    scope.postMessage = (data) => { setImmediate(() => { if (!this.dead && this.onmessage) { this.onmessage({ data: structuredClone(data) }); } }); };
  }
  postMessage(msg) { if (msg.op === 'pivot') { pivots++; } setImmediate(() => { if (!this.dead) { scope.onmessage({ data: structuredClone(msg) }); } }); }
  terminate() { this.dead = true; }
}
let pivots = 0;
const worker = () => new D.DataWorker({ Worker: ShimWorker, url: 'shim.js' });

const COLS = [{ field: 'desk' }, { field: 'ccy' }, { field: 'book' }, { field: 'qty', type: 'number' }, { field: 'price', type: 'number' }, { field: 'var', type: 'number', additive: false, measure: 'var(99, 1d)' }];
function gen(n) {
  let s = 20261212;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const D4 = ['Rates', 'Credit', 'FX', 'Equities', null], C3 = ['USD', 'EUR', 'JPY'];
  return Array.from({ length: n }, (_, i) => ({ id: 'r' + i, desk: D4[Math.floor(rnd() * 5)], ccy: C3[Math.floor(rnd() * 3)], book: 'B' + Math.floor(rnd() * 4), qty: Math.floor(rnd() * 20),
    price: rnd() < 0.1 ? null : Math.round(rnd() * 1e5) / 100, var: Math.round(rnd() * 100) }));
}
function model(rows, extra) {
  const g = G.createGridModel(Object.assign({ columns: COLS, rows: rows, getRowId: (r) => r.id }, extra));
  g.wells.drop('desk', 'rows');
  g.wells.drop('ccy', 'columns');
  g.wells.drop('qty', 'values');
  g.wells.drop('price', 'values');
  return g;
}
const strip = (a) => JSON.parse(JSON.stringify({ rows: a.rows, columns: a.columns, cells: a.cells, measures: a.measures }));

test('the pivot of a columnar model equals the client model\'s, on the page and in the worker, with a filter', async () => {
  const rows = gen(4000);
  const client = model(rows), page = model(rows, { rowModel: 'columnar', worker: false }), wk = model(rows, { rowModel: 'columnar', worker: worker() });
  assert.ok(wk.rowModel.dataWorker(), 'the worker is in use');
  for (const m of [client, page, wk]) { await m.setPivotMode(true); }
  assert.equal(pivots, 1, 'the pivot was asked of the worker, not computed on the page');
  assert.deepEqual(strip(page.answer), strip(client.answer), 'page thread equals the client model');
  assert.deepEqual(strip(wk.answer), strip(client.answer), 'worker equals the client model');
  for (const m of [client, page, wk]) { m.setFilterModel({ qty: { type: 'number', op: 'gt', value: 7 } }); await m.rowModel.idle?.(); await m.runPivot(); }
  assert.deepEqual(strip(wk.answer), strip(client.answer), 'filtered: worker equals the client model');
  assert.deepEqual(strip(page.answer), strip(client.answer), 'filtered: page equals the client model');
  for (const m of [client, page, wk]) { await m.togglePivotNode('rows', [['desk', 'Rates']]); await m.togglePivotNode('columns', [['ccy', 'USD']], false); }
  assert.deepEqual(strip(wk.answer), strip(client.answer), 'open state crosses the message');
  wk.rowModel.destroy();
});

test('a worker in use pivots; a table held without a worker is pivoted on the page\'s thread', async () => {
  const rows = gen(300);
  const g = model(rows, { rowModel: 'columnar', worker: new D.DataWorker({ Worker: ShimWorker, url: 'shim.js' }) });
  await g.setPivotMode(true);
  assert.ok(g.answer.rows.length > 1);
  const noOp = new D.DataWorker({ worker: false });
  const g2 = model(rows, { rowModel: 'columnar', worker: noOp });
  await g2.setPivotMode(true);
  assert.equal(g2.answer.rows.length, g.answer.rows.length);
});

test('PivotState crosses a message and comes back the same', () => {
  const s = new G.PivotState();
  s.toggle('rows', [['desk', 'Rates']], true);
  s.toggle('columns', [['ccy', 'USD']], false);
  s.expandToLevel('rows', 2);
  const t = G.PivotState.fromPlain(structuredClone(s.toPlain()));
  assert.deepEqual(t.toPlain(), s.toPlain());
  assert.equal(t.isOpen('rows', ['Rates', 'x']), s.isOpen('rows', ['Rates', 'x']));
});

test('pivot column sort: rows of every level ordered by one column of the pivot, nothing without a figure first, Others last', async () => {
  const rows = gen(600);
  const g = model(rows);
  g.wells.drop('book', 'rows');
  await g.setPivotMode(true);
  await g.expandPivotTo('rows', 2);
  const col = g.answer.columns.find((c) => c.value === 'EUR');
  const sort = { desk: { by: 'sum(qty)', desc: true, column: col.key }, book: { by: 'sum(qty)', desc: false, column: col.key } };
  await g.setPivotOptions({ sort: sort });
  const top = g.answer.rows.filter((r) => r.depth === 1 && r.kind !== 'grand');
  const fig = (r) => G.cellValue(g.answer, r.key, col.key, 'sum(qty)').value;
  for (let i = 1; i < top.length; i++) { assert.ok((fig(top[i - 1]) ?? -Infinity) >= (fig(top[i]) ?? -Infinity), 'descending by the EUR column'); }
  const grand = g.answer.rows.filter((r) => r.kind === 'grand');
  assert.equal(grand.length, 1);
  const under = g.answer.rows.filter((r) => r.depth === 2 && r.path[0][1] === top[0].value);
  for (let i = 1; i < under.length; i++) { assert.ok((fig(under[i - 1]) ?? Infinity) <= (fig(under[i]) ?? Infinity), 'the next level ascending'); }
  // the header's row stays above its members and its total below, with subtotals below
  const k = g.answer.rows.findIndex((r) => r.kind === 'header');
  assert.ok(k >= 0 && g.answer.rows.slice(k).some((r) => r.kind === 'total' && r.key === g.answer.rows[k].key));
  // the server's request does not carry the column
  assert.deepEqual(G.serverRequest(g.pivotView()).view.sort.desk, { by: 'sum(qty)', desc: true });
  await g.setPivotOptions({ sort: {} });
  assert.ok(g.answer.rows.length > 0);
});

test('a member without a figure goes last whichever way the order runs', () => {
  const answer = { rowDimensions: ['d'], measures: [{ label: 'm' }], columns: [{ key: 'c' }],
    rows: [{ key: 'a', kind: 'node', depth: 1 }, { key: 'b', kind: 'node', depth: 1 }, { key: 'c', kind: 'node', depth: 1 }, { key: 'o', kind: 'others', depth: 1 }, { key: '', kind: 'grand', depth: 0 }],
    cells: { 'a|c': { values: { m: 5 } }, 'b|c': { values: { m: null } }, 'c|c': { values: { m: 9 } }, 'o|c': { values: { m: 100 } } } };
  const mk = (desc) => { const a = structuredClone(answer); G.sortPivotRows(a, { d: { by: 'm', desc: desc, column: 'c' } }); return a.rows.map((r) => r.key).join(); };
  assert.equal(mk(true), 'c,a,b,o,');
  assert.equal(mk(false), 'a,c,b,o,');
});

test('column totals before their members, and after (the default)', async () => {
  const g = model(gen(200));
  g.wells.drop('desk', 'columns');
  await g.setPivotMode(true);
  await g.expandPivotTo('columns', 2);
  const after = g.answer.columns.map((c) => c.kind + ':' + c.key);
  assert.equal(after[after.length - 1].split(':')[0], 'grand');
  await g.setPivotOptions({ columnTotals: 'before' });
  const before = g.answer.columns.map((c) => c.kind + ':' + c.key);
  assert.equal(before[0].split(':')[0], 'grand', 'the grand total first');
  assert.equal(before.length, after.length);
  assert.deepEqual(before.slice().sort(), after.slice().sort(), 'the same columns, moved only');
  const t = g.answer.columns.findIndex((c) => c.kind === 'total');
  if (t >= 0) { assert.ok(g.answer.columns[t + 1] && g.answer.columns[t + 1].key.indexOf(g.answer.columns[t].key + '\u001f') === 0, 'a group total stands before its members'); }
  const rc = G.resultColumns(g.answer).map((c) => c.id);
  assert.equal(rc[0].split('::')[0], '');
  await g.setPivotOptions({ columnTotals: 'after' });
  assert.deepEqual(g.answer.columns.map((c) => c.kind + ':' + c.key), after);
});
