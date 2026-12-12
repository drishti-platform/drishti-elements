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
/* Grid parity E06: Arrow streaming ingest. A throttled IPC stream is read batch by batch into a table by column: the first table is handed out when the
   first batch lands (before the last chunk has been sent), the row count grows as the rest arrive, the model fills from it while it is sorted, filtered and
   read, masked columns (`name$masked`, `name$reason`) are the restricted cell, 64-bit integers past 2^53 and decimals are exact text, and arrowSource
   serves its blocks without ever making a row view of the frame. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as G from '../../elements/drishti-grid-model/src/drishti_index.js';
import * as D from '../../elements/drishti-data-core/src/drishti_index.js';
import '../../elements/drishti-grid-columnar/src/drishti_index.js';

const Arrow = createRequire(import.meta.url)('../../vendor/apache-arrow/21.1.0/Arrow.es2015.min.js');
const BATCH = 500, BATCHES = 6, N = BATCH * BATCHES;

/** N rows in BATCHES record batches: an id, an exact 64-bit integer (past 2^53 on some rows), a decimal with scale 2, a desk with a mask and a reason beside it. */
function ipc() {
  const desks = ['Rates', 'Credit', 'FX', 'Equities'];
  const t0 = Arrow.tableFromArrays({
    id: Int32Array.from({ length: N }, (_, i) => i),
    big: Arrow.vectorFromArray(Array.from({ length: N }, (_, i) => (i % 97 === 0 ? null : i % 50 === 0 ? 2n ** 60n + BigInt(i) : BigInt(i))), new Arrow.Int64()),
    amt: Arrow.vectorFromArray(Array.from({ length: N }, (_, i) => Uint32Array.of(1000000 + i, 0, 0, 0)), new Arrow.Decimal(2, 18, 128)),
    qty: Float64Array.from({ length: N }, (_, i) => (i * 7) % 31),
    desk: Array.from({ length: N }, (_, i) => desks[i % 4]),
    'desk$masked': Array.from({ length: N }, (_, i) => i % 10 === 3),
    'desk$reason': Array.from({ length: N }, (_, i) => (i % 10 === 3 ? 'no entitlement' : null)) });
  const parts = Array.from({ length: BATCHES }, (_, k) => t0.slice(k * BATCH, (k + 1) * BATCH).batches[0]);
  return Arrow.tableToIPC(new Arrow.Table(t0.schema, parts), 'stream');
}

/** A body that sends the bytes in chunks, one a tick apart; `sent` counts the chunks out. */
function throttled(bytes, chunks) {
  const state = { sent: 0 }, size = Math.ceil(bytes.length / chunks);
  let at = 0;
  const body = new ReadableStream({ async pull(c) {
    await new Promise((r) => setTimeout(r, 5));
    if (at >= bytes.length) { c.close(); return; }
    c.enqueue(bytes.subarray(at, at + size)); at += size; state.sent++;
  } });
  return { body: body, state: state, chunks: Math.ceil(bytes.length / size) };
}

test('the first table is handed out before the last chunk is sent; the rows grow; the final table is every row', async () => {
  const bytes = ipc(), src = throttled(bytes, 24), seen = [];
  const t = await D.streamTable(src.body, { Arrow: Arrow, onTable: (table, info) => seen.push({ rows: table.length, final: info.final, sent: src.state.sent, batches: info.batches }) });
  assert.equal(t.length, N);
  assert.ok(seen.length >= 3, 'a first table, growth, the final');
  assert.ok(seen[0].rows > 0 && seen[0].rows < N && seen[0].sent < src.chunks, 'painted before the stream ended: ' + JSON.stringify(seen[0]));
  assert.ok(seen.every((s, i) => i === 0 || s.rows >= seen[i - 1].rows) && seen[seen.length - 1].final && seen[seen.length - 1].rows === N);
  assert.ok(seen.slice(0, -1).every((s) => !s.final));
  assert.ok(seen.length <= 2 + Math.ceil(Math.log2(BATCHES)) + 1, 'grows by doubling, not at every batch: ' + seen.length);
});

test('values are exact: 64-bit integers past 2^53 are text, safe ones numbers, decimals text with their scale, nulls stay null', async () => {
  const t = await D.streamTable(ipc(), { Arrow: Arrow });
  const big = t.vector('big'), amt = t.vector('amt');
  assert.equal(big.get(0), null);
  assert.equal(String(big.get(50)), String(2n ** 60n + 50n), 'exact past 2^53');
  assert.equal(String(big.get(7)), '7');
  assert.equal(amt.get(0), '10000.00');
  assert.equal(amt.get(5), '10000.05');
  assert.equal(t.value('qty', 3), 21);
  assert.deepEqual(t.names, ['id', 'big', 'amt', 'qty', 'desk'], 'the mask and reason columns are not data columns');
});

test('a masked cell is the restricted cell with its reason, the others their words', async () => {
  const t = await D.streamTable(ipc(), { Arrow: Arrow });
  assert.deepEqual(t.value('desk', 3), { $masked: true, reason: 'no entitlement' });
  assert.equal(t.value('desk', 4), 'Rates');
  assert.ok(t.vector('desk') instanceof D.MaskedVector);
  const cols = new G.ColumnModel([{ field: 'id' }, { field: 'desk' }, { field: 'qty', type: 'number' }]), m = G.rowModelFor({ table: t, rowModel: 'columnar' }, cols);
  const row = m.rowAt(3).row;
  assert.equal(row.desk.$masked, true);
  assert.equal(G.formatValue(row.desk, cols.get('desk'), row), 'Restricted', 'drawn as the restricted words (a reason is shown once the host has registered its word)');
});

test('the model fills while the stream arrives: rows grow, a sort and a filter hold, scrolling reads rows that are in', async () => {
  const cols = new G.ColumnModel([{ field: 'id' }, { field: 'qty', type: 'number' }, { field: 'big' }, { field: 'desk' }]);
  const m = G.rowModelFor({ rowModel: 'columnar', rows: [], getRowId: undefined }, cols), counts = [];
  m.events.on('loading', (e) => counts.push(e.rows));
  m.setSortModel([{ colId: 'qty', sort: 'desc' }]);
  const src = throttled(ipc(), 24);
  let sawPartial = false;
  m.events.on('rowsChanged', () => { if (m.rowCount() > 0 && m.rowCount() < N) { sawPartial = true; assert.ok(m.rowAt(0) && m.rowAt(m.rowCount() - 1)); } });
  const done = m.stream(src.body, { Arrow: Arrow });
  await done;
  await m.idle();
  assert.ok(sawPartial, 'rows were readable before the last batch');
  assert.equal(counts[counts.length - 1], N);
  assert.equal(m.rowCount(), N);
  assert.equal(m.rowAt(0).row.qty, 30, 'sorted by qty, largest first, once all rows are in');
  m.setFilterModel({ qty: { type: 'number', op: 'gt', value: 25 } });
  await m.idle();
  const want = Array.from({ length: N }, (_, i) => (i * 7) % 31).filter((q) => q > 25).length;
  assert.equal(m.rowCount(), want);
});

test('arrowSource answers blocks from the columns and never makes the frame\'s row views', async () => {
  const fr = D.fromArrow(ipc(), Arrow);
  let rowsCalled = 0;
  const real = fr.rows.bind(fr);
  fr.rows = () => { rowsCalled++; return real(); };
  const s = D.arrowSource(fr);
  const a = await s.getRows({ startRow: 0, endRow: 5, sortModel: [{ colId: 'qty', sort: 'desc' }], filterModel: { qty: { type: 'number', op: 'lt', value: 20 } } });
  assert.equal(a.rows.length, 5);
  assert.ok(a.rows.every((r) => r.qty < 20) && a.rows[0].qty >= a.rows[1].qty);
  assert.equal(a.rowCount, Array.from({ length: N }, (_, i) => (i * 7) % 31).filter((q) => q < 20).length);
  const q = await s.getRows({ startRow: 0, endRow: 3, quickFilter: 'rates', sortModel: [] });
  assert.ok(q.rows.every((r) => r.desk === 'Rates'));
  assert.equal(rowsCalled, 0, 'no row views for a sort, a filter or a quick filter');
  const g = await s.getRows({ startRow: 0, endRow: 10, rowGroupCols: ['desk'], valueCols: [{ colId: 'qty', aggFunc: 'sum' }] });
  assert.equal(g.rows.length, 4);
  assert.equal(rowsCalled, 1, 'the row source is made when a grouped block is asked');
});
