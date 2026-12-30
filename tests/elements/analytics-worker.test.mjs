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
/* drishti-analytics (preview), part 3: the analytics worker file and AnalyticsRunner. The worker module (the data worker with the kernel operations
   registered and the message guard in front) runs behind a message shim (messages copied as a browser copies them, delivered in a later task); the
   browser run drives it in real workers. Covered: off as shipped, unavailable without a worker, a table from Arrow bytes and from typed arrays, an answer
   read into a ColumnTable with its metadata, a plan refused on the page before anything is posted, a message naming an address refused by the worker,
   the data worker's own decode still answering (Arrow from its fixed address), the ledger, drop, a restart that brings back a table made with load()
   and loses one made without, and the time limit that ends and restarts the worker. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { A, workerScope, fixture } from './analytics/support.mjs';

workerScope();
const scope = globalThis.self;
await import('../../elements/drishti-analytics/drishti_analytics-worker.js');
const { AnalyticsRunner } = await import('../../elements/drishti-analytics/src/drishti_index.js');
const { KERNEL_SHA256 } = await import('../../elements/drishti-analytics/src/drishti_analytics-engine.js');

let posted = 0;
class ShimWorker {
  constructor() {
    this.onmessage = null; this.onerror = null; this.dead = false;
    scope.postMessage = (data) => { setImmediate(() => { if (!this.dead && this.onmessage) { this.onmessage({ data: structuredClone(data) }); } }); };
  }
  postMessage(msg) { posted++; if (this.drop && this.drop(msg)) { return; } setImmediate(() => { if (!this.dead) { scope.onmessage({ data: structuredClone(msg) }); } }); }
  terminate() { this.dead = true; }
}
const runner = (o) => new AnalyticsRunner(Object.assign({ enabled: true, Worker: ShimWorker, workerUrl: 'shim.js', Arrow: A }, o));

test('runner: off as shipped; unavailable with no worker', async () => {
  const off = new AnalyticsRunner({ Worker: ShimWorker, workerUrl: 'shim.js' });
  assert.equal(off.state, 'off');
  assert.equal(off.dataWorker, null);
  await assert.rejects(off.table({ columns: { x: Float64Array.of(1) } }), (e) => e.code === 'AN-503' && /off on this page/.test(e.message));
  const none = new AnalyticsRunner({ enabled: true, workerUrl: 'shim.js' });              // Node has no Worker
  assert.equal(none.state, 'unavailable');
  await assert.rejects(none.query('t1', { v: 1 }), (e) => e.code === 'AN-503' && /server source/.test(e.message));
});

test('runner: a table from Arrow bytes; a plan\'s answer is a ColumnTable with its metadata, frozen', async () => {
  const an = runner();
  assert.equal(an.state, 'ready');
  assert.ok(an.dataWorker);
  const t = await an.table({ arrow: fixture('sample.arrow'), name: 'sample' });
  assert.deepEqual([t.rows, t.origin, t.preview, t.wasm], [3000, 'page', false, KERNEL_SHA256]);
  const r = await an.query(t, { v: 1, groupBy: ['desk'], aggregates: [{ as: 'n', op: 'count' }], limit: { rows: 3 } });
  assert.ok(Object.isFrozen(r) && Object.isFrozen(r.meta));
  assert.deepEqual(r.table.names, ['desk', 'n']);
  assert.equal(r.table.length, 3);
  assert.equal(r.meta.total, 5);
  assert.deepEqual([r.meta.form, r.meta.origin, r.meta.preview, r.meta.wasm], ['groups', 'page', true, KERNEL_SHA256]);     // every answer of a page-held table is a preview
  assert.match(r.meta.plan, /^[0-9a-f]{64}$/);
  assert.equal(typeof r.table.rowView(0).n, 'number');
  const s = await an.stats();
  assert.ok(s.bytes > 0 && s.tables.some((x) => x.id === t.id && x.kind === 'kernel'));
  an.dispose();
});

test('runner: a table from typed arrays; a plan is refused on the page before anything is posted; a refusal keeps its code', async () => {
  const an = runner();
  const t = await an.table({ columns: { d: ['a', 'b', 'a'], x: Float64Array.of(1, 2, 3) } });
  const before = posted;
  await assert.rejects(an.query(t, { v: 1, top: 3 }), (e) => e.code === 'AN-400' && /no key "top"/.test(e.message));
  assert.equal(posted, before);
  await assert.rejects(an.query(t, { v: 1, groupBy: ['x'], aggregates: [{ op: 'count' }] }), (e) => e.code === 'AN-422' && /grouping by the number column x/.test(e.message));
  const top = await an.query(t, { v: 1, sort: [{ col: 'x', dir: 'desc' }], limit: { rows: 2 } });
  assert.deepEqual([top.table.value('x', 0), top.table.value('x', 1)], [3, 2]);
  await assert.rejects(an.query(t, { v: 1, aggregates: [{ op: 'sum', col: 'zz' }] }), (e) => e.code === 'AN-404');
  const r = await an.query(t, { v: 1, filter: { col: 'd', eq: 'a' }, aggregates: [{ as: 's', op: 'sum', col: 'x' }] });
  assert.equal(r.table.value('s', 0), 4);
  await an.drop(t);
  await assert.rejects(an.query(t, { v: 1 }), (e) => e.code === 'AN-410');
  an.dispose();
});

test('worker: a message naming an address is refused; the data worker\'s decode still answers, Arrow from its fixed address', async () => {
  const an = runner(), dw = an.dataWorker;
  await assert.rejects(dw.ask({ op: 'decode', buffer: new ArrayBuffer(8), arrow: 'https://elsewhere.example/a.js' }), /may not name an address/);
  await assert.rejects(dw.ask({ op: 'an.call', key: 't', name: 'x' }), /no operation an\.call/);
  const bytes = A.tableToIPC(A.tableFromArrays({ x: Float64Array.of(1, 2) }), 'stream');
  const frame = await dw.decode(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  assert.equal(frame.length, 2);
  an.dispose();
});

test('runner: a restart brings back a table made with load() and loses one made without', async () => {
  const an = runner();
  let loads = 0;
  const kept = await an.table({ columns: { x: Float64Array.of(1, 2, 3) }, load: () => { loads++; return { columns: { x: Float64Array.of(1, 2, 3) } }; } });
  const lost = await an.table({ columns: { x: Float64Array.of(4) } });
  an.restart();
  assert.deepEqual(an.tables.map((t) => t.gone), [true, true]);
  const r = await an.query(kept, { v: 1, aggregates: [{ as: 's', op: 'sum', col: 'x' }] });
  assert.equal(r.table.value('s', 0), 6);
  assert.equal(loads, 1);
  await assert.rejects(an.query(lost, { v: 1 }), (e) => e.code === 'AN-410' && /give it again/.test(e.message));
  an.dispose();
});

test('runner: at the time limit the worker is ended and started again (AN-408), and the tables are gone', async () => {
  class SlowWorker extends ShimWorker { constructor() { super(); this.drop = (m) => m.op === 'an.query'; } }
  const an = runner({ Worker: SlowWorker, timeoutMs: 50 });
  const t = await an.table({ columns: { x: Float64Array.of(1) } });
  const first = an.dataWorker;
  await assert.rejects(an.query(t, { v: 1 }), (e) => e.code === 'AN-408' && /time limit/.test(e.message));
  assert.notEqual(an.dataWorker, first);
  assert.equal(an.tables[0].gone, true);
  an.dispose();
});

test('runner: a matrix answer reaches the page as drishti-data-core\'s ListVector (each row a view on one Float64Array), never as rows', async () => {
  const an = runner();
  const t = await an.table({ columns: { d: ['a', 'b', 'a'], m: { matrix: Float64Array.of(1, 2, 3, 4, 5, 6), width: 2 } } });
  const r = await an.query(t, { v: 1, groupBy: ['d'], aggregates: [{ as: 'v', op: 'vsum', matrix: 'm' }], sort: [{ col: 'd' }] });
  const col = r.table.vector('v');
  assert.equal(col.kind, 'list');
  assert.equal(col.size, 2);
  assert.ok(col.get(0) instanceof Float64Array && col.get(0).buffer === col.get(1).buffer);
  assert.deepEqual([Array.from(col.get(0)), Array.from(col.get(1))], [[6, 8], [3, 4]]);
  assert.equal(r.meta.preview, true);
  an.dispose();
});

test('runner: newest wins per consumer: a component\'s newer plan cancels its own older one, never another component\'s', async () => {
  const an = runner();
  const t = await an.table({ columns: { d: ['a', 'b', 'a'], x: Float64Array.of(1, 2, 3) } });
  const plan = { v: 1, aggregates: [{ as: 's', op: 'sum', col: 'x' }] };
  const [grid, chartOld, chartNew, other] = await Promise.all([an.query(t, plan), an.query(t, plan, { consumer: 'chart' }), an.query(t, plan, { consumer: 'chart' }), an.query(t, plan, { consumer: 'pivot' })]);
  assert.equal(grid.table.value('s', 0), 6);                                             // no consumer: never cancelled
  assert.equal(chartOld.meta.cancelled, true);                                            // the chart's older plan gave way to its newer one
  assert.equal(chartNew.table.value('s', 0), 6);
  assert.equal(other.table.value('s', 0), 6);                                             // another consumer is untouched
  an.dispose();
});
