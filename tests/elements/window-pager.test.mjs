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
/* Grid parity E08: the window row model (the rows a viewer holds of a set the server keeps current) and the pager (a presenter over any row model).
   The kit runs over the window model; its merge is the one LiveRows of drishti-grid-live uses; the pager is shown over the client, the columnar and the
   server models: the rows and counts of each page, the page keys at the edge of a page, the status in words, the page after a sort, a transaction. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G_0 from '../../elements/drishti-grid-live/src/drishti_index.js';
import * as G_1 from '../../elements/drishti-grid-model/src/drishti_index.js';
const G = { ...G_0, ...G_1 };
import * as D from '../../elements/drishti-data-core/src/drishti_index.js';
import * as W from '../../elements/drishti-grid-window/src/drishti_index.js';
import '../../elements/drishti-grid-columnar/src/drishti_index.js';
import { runKit, ROWS, COLS, shown } from './row-model-kit.mjs';

runKit('window model', (rows, cols) => G.rowModelFor({ rowModel: 'window', rows: rows, windowKey: 'id', windowVersion: 'v' }, cols));
runKit('pager over the client model (one page holds everything)', (rows, cols) => G.rowModelFor({ rows: rows, getRowId: (r) => r.id, pagination: { pageSize: 1000 } }, cols));

const server = (id, version, doc) => ({ id: id, version: version, doc: Object.assign({ name: id }, doc || {}) });
const asRow = (r) => Object.assign({}, r.doc, { id: String(r.id), v: r.version });
const cols = () => new G.ColumnModel([{ field: 'id' }, { field: 'name' }, { field: 'qty', type: 'number', aggFunc: 'sum' }]);
const make = (extra) => G.rowModelFor(Object.assign({ rowModel: 'window', rows: [], windowKey: 'id', windowVersion: 'v', windowRow: asRow }, extra), cols());

test('the window model holds rows by key and merges by version, as LiveRows does', () => {
  const m = make();
  const held = m.load([server('T-1', 1, { qty: 1 }), server('T-2', 1)], 2, 5);
  m.setRows(held);
  assert.equal(held.length, 2);
  assert.equal(m.seq, 5);
  assert.equal(m.size, 2);
  const ev = { upserts: [server('T-1', 2, { qty: 2 }), server('T-3', 1)], removes: ['T-2'], total: 2, seq: 6 };
  const tx = m.merge(ev);
  assert.deepEqual([tx.add.length, tx.update.length, tx.remove.length, tx.stale], [1, 1, 1, 0]);
  const again = m.merge({ upserts: [server('T-1', 2, { qty: 99 }), server('T-1', 1, { qty: 0 })] });
  assert.deepEqual([again.update.length, again.stale], [0, 2]);
  assert.equal(m.byId.get('T-1').qty, 2);
  // the very same events through LiveRows give the very same transaction (one way to merge)
  const live = new G.LiveRows();
  live.load([server('T-1', 1, { qty: 1 }), server('T-2', 1)], 2, 5);
  const ltx = live.merge(ev);
  assert.deepEqual([ltx.add.length, ltx.update.length, ltx.remove, ltx.stale], [tx.add.length, tx.update.length, tx.remove, tx.stale]);
});

test('a viewer holding a window only adds the rows it holds, unless the server lists them on top', () => {
  const m = make();
  m.setRows(m.load([server('T-1', 1)], 1000, 1));
  assert.equal(m.paged, true);
  const tx = m.merge({ upserts: [server('T-1', 2), server('T-500', 1)], total: 1000 });
  assert.deepEqual([tx.add.length, tx.update.length], [0, 1]);
  const top = m.merge({ upserts: [server('T-501', 1)], top: ['T-501'], total: 1001 });
  assert.equal(top.add.length, 1);
  assert.equal(m.total, 1001);
});

test('the window names the rows in view and a margin, or null when the set fits', async () => {
  const rows = Array.from({ length: 2000 }, (_, i) => asRow(server('T-' + i, 1, { qty: i })));
  const m = make({ rows: rows, windowTotal: 5000 });
  const ids = m.windowIds(1000, 1020);
  assert.equal(ids.length, G.WINDOW_ROWS + 21);
  assert.ok(ids.includes('T-1000') && ids.includes('T-1020') && !ids.includes('T-700'));
  const fits = make({ rows: rows, windowTotal: 2000 });
  assert.equal(fits.windowIds(0, 10), null);
  assert.deepEqual(G.windowIds(rows.map((r) => r.id), 1000, 1020, true), ids, 'the exported helper is the same function');
});

test('a transaction on the window model changes the rows the grid reads', async () => {
  const m = make({ rows: [asRow(server('A', 1, { qty: 1 })), asRow(server('B', 1, { qty: 2 }))] });
  m.setSortModel([{ colId: 'qty', sort: 'desc' }]);
  assert.equal(m.rowAt(0).id, 'B');
  const tx = m.merge({ upserts: [server('A', 2, { qty: 9 })] });
  m.applyTransaction(tx);
  assert.equal(m.rowAt(0).id, 'A');
});

const PAGE_ROWS = () => Array.from({ length: 250 }, (_, i) => ({ id: 'r' + String(i).padStart(3, '0'), desk: ['Rates', 'Credit', 'FX', 'Equities'][i % 4], ccy: ['USD', 'EUR', 'JPY'][i % 3], name: 'T' + i,
  qty: 10 * ((i * 5) % 7 + 1), price: 100 + i, note: null }));
const MODELS = [
  ['client', (o) => G.rowModelFor(Object.assign({ rows: PAGE_ROWS(), getRowId: (r) => r.id }, o), new G.ColumnModel(COLS))],
  ['columnar', (o) => G.rowModelFor(Object.assign({ rowModel: 'columnar', rows: PAGE_ROWS(), getRowId: (r) => r.id }, o), new G.ColumnModel(COLS))],
  ['server over a memory datasource', (o) => G.rowModelFor(Object.assign({ datasource: G.memoryDatasource(PAGE_ROWS()), getRowId: (r) => r.id }, o), new G.ColumnModel(COLS))]
];
MODELS.forEach(([name, mk]) => {
  test('pager over the ' + name + ' model: the rows and the counts of each page', async () => {
    const m = mk({ pagination: { pageSize: 100 } });
    await shown(m);
    assert.deepEqual([m.page, m.pageCount, m.total, m.rowCount()], [0, 3, 250, 100]);
    assert.equal(m.rowAt(0).id, 'r000');
    assert.equal(m.rowAt(100), null);
    assert.equal(m.status(), 'Rows 1-100 of 250 · page 1 of 3');
    m.setPage(2);
    await shown(m);
    assert.deepEqual([m.page, m.rowCount()], [2, 50]);
    assert.equal(m.rowAt(0).id, 'r200');
    assert.equal(m.rowAt(49).id, 'r249');
    assert.equal(m.status(), 'Rows 201-250 of 250 · page 3 of 3');
    assert.equal(m.indexOfId('r205'), 5, 'an id on this page');
    assert.equal(m.indexOfId('r005'), -1, 'an id on another page');
    assert.equal(m.pageOfId('r005'), 0);
    assert.equal(m.next(), false, 'there is no page after the last');
    assert.deepEqual(G.rowModelProblems(m), []);
  });
  test('pager over the ' + name + ' model: a sort goes back to the first page, a page size keeps the first row, a filter changes the count', async () => {
    const m = mk({ pagination: { pageSize: 50 } });
    await shown(m);
    m.setPage(3);
    m.setSortModel([{ colId: 'price', sort: 'desc' }]);
    await shown(m);
    assert.equal(m.page, 0);
    assert.equal(m.rowAt(0).id, 'r249');
    m.setPage(2);
    m.setPageSize(100);
    await shown(m);
    assert.equal(m.page, 1, 'row 101 (the first of page 3 of 50) is on page 2 of 100');
    assert.equal(m.rowAt(0).id, 'r149');
    m.setFilterModel({ desk: { type: 'set', values: ['Rates'] } });
    await shown(m);
    assert.deepEqual([m.page, m.total, m.pageCount, m.rowCount()], [0, 63, 1, 63]);
  });
});

test('pager over groups: group rows and open groups page like any rows', async () => {
  const m = MODELS[0][1]({ pagination: { pageSize: 10 } });
  m.setGrouping({ rowGroupCols: ['desk'] });
  assert.equal(m.total, 4);
  m.expandToLevel(Infinity);
  assert.equal(m.total, 254);
  assert.equal(m.pageCount, 26);
  assert.equal(m.rowAt(0).kind, 'group');
});

test('the page keys turn the page at the edge of one and scroll within it otherwise', () => {
  const g = G.createGridModel({ columns: COLS, rows: PAGE_ROWS(), pagination: { pageSize: 20 } });
  const n = g.navigator;
  n.setFocus(0, 0);
  assert.ok(n.handleKey({ key: 'PageDown' }).focus.row > 0 && g.rowModel.page === 0, 'within the page by a screenful');
  n.setFocus(19, 0);
  const t = n.handleKey({ key: 'PageDown' });
  assert.equal(g.rowModel.page, 1);
  assert.deepEqual(t.focus, { row: 0, col: 0 }, 'the first row of the next page');
  const u = n.handleKey({ key: 'PageUp' });
  assert.equal(g.rowModel.page, 0);
  assert.equal(u.focus.row, 19, 'the last row of the previous page');
});

test('a page change is said politely, in words', () => {
  const m = MODELS[0][1]({ pagination: { pageSize: 100 } });
  const seen = [];
  m.events.on('pageChanged', (e) => seen.push(e.text));
  m.setPage(1);
  assert.deepEqual(seen, ['Rows 101-200 of 250 · page 2 of 3']);
  assert.equal(m.setPage(1), false);
  assert.equal(seen.length, 1);
});

test('state II (E21): the page and its size are kept with the grid state and given back after the sort', async () => {
  const mk = () => G.createGridModel({ columns: [{ field: 'id' }, { field: 'qty', type: 'number' }], rows: Array.from({ length: 250 }, (_, i) => ({ id: 'r' + i, qty: i })), getRowId: (r) => r.id, pagination: { pageSize: 100 } });
  const a = mk(); a.setSortModel([{ colId: 'qty', sort: 'desc' }]); a.rowModel.setPage(2);
  const st = JSON.parse(JSON.stringify(a.getState()));
  assert.deepEqual(st.paging, { page: 2, size: 100 });
  const b = mk(); await b.setState(st);
  assert.equal(b.rowModel.page, 2); assert.equal(b.rowAt(0).id, 'r49');                // the same page of the same order
  const plain = G.createGridModel({ columns: [{ field: 'id' }], rows: [{ id: 'x' }], getRowId: (r) => r.id });
  assert.equal(plain.getState().paging, null);                                      // no pager: nothing kept
});
