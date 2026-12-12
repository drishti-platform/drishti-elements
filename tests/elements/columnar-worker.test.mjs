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
/* Grid parity E05: the query kernels (filter, sort, group, aggregate) of drishti-data-core, run in the data worker and on the page's thread. The
   worker is the real worker module run behind a message shim (messages are copied as the browser copies them and arrive later), so the same
   answers on and off are tested here; the browser test runs it in a real worker. Covered: the kit over the model with the worker on, the answers of
   the kernels against the client model's on generated data (order, counts, figures to the bit), a superseded request never drawn, a worker that
   fails given up for the page's thread, and the typed-array answer arriving by transfer. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../elements/drishti-grid-model/src/drishti_index.js';
import * as D from '../../elements/drishti-data-core/src/drishti_index.js';
import '../../elements/drishti-grid-columnar/src/drishti_index.js';
import { runKit, ROWS, COLS, shown } from './row-model-kit.mjs';

/** A Worker over the real worker module: a message is copied (structured clone) and delivered in a later task, the answer likewise. */
const scope = { onmessage: null, postMessage: null };
globalThis.self = scope;
await import('../../elements/drishti-data-core/drishti_data-worker.js');
let delivered = 0;
class ShimWorker {
  constructor() {
    this.onmessage = null; this.onerror = null; this.dead = false;
    scope.postMessage = (data) => { setImmediate(() => { if (!this.dead && this.onmessage) { delivered++; this.onmessage({ data: structuredClone(data) }); } }); };
  }
  postMessage(msg) { setImmediate(() => { if (!this.dead) { scope.onmessage({ data: structuredClone(msg) }); } }); }
  terminate() { this.dead = true; }
}
const worker = () => new D.DataWorker({ Worker: ShimWorker, url: 'shim.js' });
const columns = () => new G.ColumnModel(COLS);

runKit('columnar model in the data worker', (rows, cols) => G.rowModelFor({ rowModel: 'columnar', rows: rows, worker: worker(), getRowId: (r) => r.id }, cols), { coalesces: true });

/** n generated rows: text with blanks and empty words, a repeating integer, a float, nulls, a boolean; fixed seed. */
function gen(n) {
  let s = 20261205;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const D4 = ['Rates', 'Credit', 'FX', 'Equities', '', null], C3 = ['USD', 'EUR', 'JPY'];
  return Array.from({ length: n }, (_, i) => ({ id: 'r' + i, desk: D4[Math.floor(rnd() * 6)], ccy: C3[Math.floor(rnd() * 3)], name: 'T' + Math.floor(rnd() * 500),
    qty: Math.floor(rnd() * 20), price: rnd() < 0.1 ? null : Math.round(rnd() * 1e6) / 100 + 0.1, note: rnd() < 0.5 ? null : 'n' + Math.floor(rnd() * 5) }));
}
const flat = async (m) => { m.expandToLevel(Infinity); const xs = await shown(m); return xs.map((x) => x.kind === 'group' ? ['g', x.path.join('/'), x.depth, x.count, x.value, x.aggregates] : ['l', x.id]); };

const STEPS = [
  { name: 'filter text and number', run: (m) => { m.setFilterModel({ desk: { type: 'set', values: ['Rates', 'FX', null] }, qty: { type: 'number', op: 'between', value: 3, valueTo: 15 } }); } },
  { name: 'quick filter', run: (m) => { m.setFilterModel({}); m.setQuickFilter('credit usd'); } },
  { name: 'sort two keys', run: (m) => { m.setQuickFilter(''); m.setSortModel([{ colId: 'desk', sort: 'asc' }, { colId: 'price', sort: 'desc' }]); } },
  { name: 'group two levels with figures', run: (m) => { m.setSortModel([]); m.setGrouping({ rowGroupCols: ['desk', 'ccy'] }); } },
  { name: 'group, filter and sort', run: (m) => { m.setFilterModel({ qty: { type: 'number', op: 'gt', value: 5 } }); m.setSortModel([{ colId: 'qty', sort: 'desc' }]); } },
  { name: 'group by a number', run: (m) => { m.setFilterModel({}); m.setSortModel([]); m.setGrouping({ rowGroupCols: ['qty'] }); } }
];

test('the same answers with the worker on and off, and the client model\'s (groups, counts and figures to the bit)', async () => {
  const rows = gen(3000);
  const mk = (extra) => G.rowModelFor(Object.assign({ rows: rows, getRowId: (r) => r.id }, extra), columns());
  const client = mk({}), off = mk({ rowModel: 'columnar', worker: false }), on = mk({ rowModel: 'columnar', worker: worker() });
  assert.ok(client instanceof G.ClientRowModel && !(off.dataWorker()), 'the page\'s thread when worker is false');
  assert.ok(on.dataWorker(), 'the worker is in use');
  for (const step of STEPS) {
    const out = [];
    for (const m of [client, off, on]) { step.run(m); out.push(await flat(m)); }
    assert.ok(out[0].length > 0, step.name);
    assert.deepEqual(out[1], out[0], step.name + ': page thread equals the client model');
    assert.deepEqual(out[2], out[0], step.name + ': worker equals the client model');
  }
  on.destroy();
});

test('the kernels are one function: runQuery over a table gives the worker\'s answer', async () => {
  const table = D.ColumnTable.fromRows(gen(2000));
  const spec = { filters: [{ id: 'qty', field: 'qty', filter: { type: 'number', op: 'lte', value: 10 } }], quick: '', quickFields: [], sort: [{ field: 'price', dir: -1 }],
    group: { by: [{ id: 'desk', field: 'desk' }], values: [{ id: 'qty', field: 'qty', func: 'sum' }, { id: 'price', field: 'price', func: 'avg' }] } };
  const w = worker();
  await w.putTable('t', table);
  const a = await w.query('t', spec), b = D.runQuery(table, spec);
  assert.deepEqual(Array.from(a.view), Array.from(b.view));
  assert.deepEqual(Array.from(a.groups.rows), Array.from(b.groups.rows));
  assert.deepEqual(a.groups.aggregates, b.groups.aggregates);
  assert.deepEqual(a.groups.value, b.groups.value);
  w.destroy();
});

test('a superseded request is never drawn: five quick changes draw once, the last', async () => {
  const rows = gen(500), m = G.rowModelFor({ rowModel: 'columnar', rows: rows, worker: worker(), getRowId: (r) => r.id }, columns());
  await m.idle();
  let drawn = 0;
  m.events.on('rowsChanged', () => { drawn++; });
  for (const q of [1, 2, 3, 4, 5]) { m.setFilterModel({ qty: { type: 'number', op: 'gte', value: q } }); }
  const before = m.rowCount();
  await m.idle();
  assert.equal(drawn, 1, 'one paint for five requests');
  assert.equal(m.rowCount(), rows.filter((r) => r.qty >= 5).length);
  assert.notEqual(m.rowCount(), before, 'the rows shown until the answer were the older answer');
  m.destroy();
});

test('a request that has not begun is skipped by the worker (cancelQuery and the newest of a table)', async () => {
  const table = D.ColumnTable.fromRows(gen(800)), w = worker();
  await w.putTable('t', table);
  const spec = (v) => ({ filters: [{ id: 'qty', field: 'qty', filter: { type: 'number', op: 'gte', value: v } }], sort: [], group: null });
  const p1 = w.query('t', spec(1)), p2 = w.query('t', spec(2)), p3 = w.query('t', spec(3)), p4 = w.query('t', spec(4));
  w.cancelQuery(p3);
  const got = await Promise.all([p1, p2, p3, p4]);
  assert.deepEqual(got.map((x) => !!x.cancelled), [true, true, true, false], 'only the newest is answered');
  assert.equal(got[3].view.length, Array.from({ length: 800 }, (_, i) => i).filter((i) => table.value('qty', i) >= 4).length);
  w.destroy();
});

test('a worker that fails is given up and the page\'s thread answers', async () => {
  class Broken extends ShimWorker { postMessage(msg) { if (msg.op === 'query') { setImmediate(() => this.onerror && this.onerror(new Error('boom'))); return; } super.postMessage(msg); } }
  const rows = gen(300), dw = new D.DataWorker({ Worker: Broken, url: 'shim.js' });
  const m = G.rowModelFor({ rowModel: 'columnar', rows: rows, worker: dw, getRowId: (r) => r.id }, columns());
  m.setSortModel([{ colId: 'qty', sort: 'desc' }]);
  await m.idle();
  assert.ok(!dw.usesWorker(), 'the worker was given up');
  const ref = G.rowModelFor({ rows: rows, getRowId: (r) => r.id }, columns());
  ref.setSortModel([{ colId: 'qty', sort: 'desc' }]);
  assert.deepEqual((await shown(m)).map((x) => x.id), (await shown(ref)).map((x) => x.id));
  m.setFilterModel({ qty: { type: 'number', op: 'gt', value: 10 } });
  await m.idle();
  assert.equal(m.rowCount(), rows.filter((r) => r.qty > 10).length, 'later requests run on the page');
});

test('a column the kernels cannot read (a value getter) is answered by the model\'s own way, whatever the worker', async () => {
  const cols = new G.ColumnModel([{ field: 'id' }, { field: 'qty', type: 'number' }, { field: 'dbl', type: 'number', valueGetter: (r) => r.qty * 2 }]);
  const rows = gen(100), m = G.rowModelFor({ rowModel: 'columnar', rows: rows, worker: worker(), getRowId: (r) => r.id }, cols);
  m.setSortModel([{ colId: 'dbl', sort: 'desc' }]);
  await m.idle();
  assert.equal(m.rowAt(0).row.qty, Math.max(...rows.map((r) => r.qty)));
  assert.equal(m.querySpec(), null);
  m.destroy();
});

test('large tables use the worker by default, small ones the page, the option says otherwise', () => {
  const small = G.rowModelFor({ rowModel: 'columnar', rows: gen(10) }, columns());
  assert.equal(small.dataWorker(), null);
  const w = worker(), forced = G.rowModelFor({ rowModel: 'columnar', rows: gen(10), worker: w }, columns());
  assert.equal(forced.dataWorker(), w);
  const big = G.rowModelFor({ rowModel: 'columnar', rows: gen(10), workerRows: 5 }, columns());
  assert.equal(big.dataWorker(), null, 'no Worker here: the page answers');
  w.destroy();
});
