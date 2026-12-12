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
/* One grid, two stores: the grid features beyond the row-model kit (pivot, the live pivot's incremental update, master-detail's rows, the AG
   adapter's ids and nodes, tree data's visible fallback) run on the plain rows and on the columnar rows and must answer the same. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G_0 from '../../elements/drishti-grid-ag/src/drishti_index.js';
import * as G_1 from '../../elements/drishti-grid-model/src/drishti_index.js';
const G = { ...G_0, ...G_1 };
import '../../elements/drishti-grid-columnar/src/drishti_index.js';

const DESKS = ['Rates', 'FX', 'Credit'], REGIONS = ['EMEA', 'APAC', 'Americas'], BOOKS = ['A', 'B'];
const DATA = () => {
  const out = [];
  let n = 0;
  DESKS.forEach((d, i) => REGIONS.forEach((r, j) => BOOKS.forEach((b, k) => {
    n++;
    out.push({ id: 'T' + n, desk: d, region: r, book: b, mtm: (i + 1) * 100 - j * 7 + k * 3, qty: n % 4 + 1 });
  })));
  return out;
};
const COLUMNS = [{ field: 'id' }, { field: 'desk' }, { field: 'region' }, { field: 'book' }, { field: 'mtm', type: 'number' }, { field: 'qty', type: 'number' }];
const STORES = ['client', 'columnar'];
const plain = (x) => JSON.parse(JSON.stringify(x));
const pivoted = async (store, rows) => {
  const m = G.createGridModel({ columns: COLUMNS, rows: rows || DATA(), rowModel: store, getRowId: (r) => r.id });
  m.wells.setState({ rows: ['desk', 'book'], columns: ['region'], values: [{ colId: 'mtm', aggFunc: 'sum' }, { colId: 'qty', aggFunc: 'avg' }], filters: [] });
  m.pivotState.expandToLevel('rows', 2);
  await m.setPivotMode(true);
  return m;
};
const ag = (store, extra) => G.createGridFromAgOptions(null, Object.assign({ columnDefs: COLUMNS.map((c) => Object.assign({}, c)), rowData: DATA(), getRowId: (p) => p.data.id,
  drishti: { rowModel: store } }, extra), { out: { warn() {}, info() {} } });

test('pivot: the answer on columnar rows equals the answer on plain rows', async () => {
  const [a, b] = await Promise.all(STORES.map((s) => pivoted(s)));
  assert.equal(a.rowModelChoice.name, 'client'); assert.equal(b.rowModelChoice.name, 'columnar');
  assert.deepEqual(plain(b.answer.cells), plain(a.answer.cells));
  assert.deepEqual(b.answer.rows.map((r) => r.kind + ':' + r.key), a.answer.rows.map((r) => r.kind + ':' + r.key));
});

test('pivot: a filter narrows both stores the same way', async () => {
  const [a, b] = await Promise.all(STORES.map((s) => pivoted(s)));
  for (const m of [a, b]) { m.rowModel.setFilterModel({ desk: { type: 'text', op: 'equals', value: 'fx' } }); await m.runPivot(); }
  assert.deepEqual(plain(b.answer.cells), plain(a.answer.cells));
  assert.ok(a.answer.rows.length > 0);
});

test('live pivot: an update by transaction is folded in the same way on both stores', async () => {
  const [a, b] = await Promise.all(STORES.map((s) => pivoted(s)));
  const edit = (m) => m.applyTransaction({ update: [Object.assign(DATA()[4], { mtm: 12345 })], add: [{ id: 'N1', desk: 'FX', region: 'EMEA', book: 'A', mtm: 5, qty: 1 }] });
  edit(a); edit(b);
  await Promise.all([a.rowModel.idle ? a.rowModel.idle() : 0, b.rowModel.idle ? b.rowModel.idle() : 0]);
  assert.deepEqual(plain(b.answer.cells), plain(a.answer.cells));
  const u = (m) => m.applyTransaction({ update: [Object.assign(DATA()[0], { mtm: -77 })] });
  u(a); u(b);
  assert.deepEqual(plain(b.answer.cells), plain(a.answer.cells));
});

test('master-detail: the row a detail asks about is the same on both stores (isMaster sees fields)', async () => {
  for (const s of STORES) {
    const asked = [];
    const m = G.createGridModel({ columns: COLUMNS, rows: DATA(), rowModel: s, getRowId: (r) => r.id,
      detail: { render: () => 'd', height: 100, isMaster: (r) => { asked.push(r.id); return r.mtm > 150; } } });
    assert.equal(m.detailEnabled(), true);
    const x = m.rowModel.rowAt(0);
    assert.equal(x.kind, 'leaf'); assert.equal(x.row.id, 'T1'); assert.equal(x.row.mtm, DATA()[0].mtm);
    const masters = [];
    for (let i = 0; i < m.rowCount(); i++) { const r = m.rowModel.rowAt(i).row; if (m.o.detail.isMaster(r)) { masters.push(r.id); } }
    assert.deepEqual(masters, DATA().filter((r) => r.mtm > 150).map((r) => r.id), s);
  }
});

test('AG adapter: nodes, ids, selection and rowData give the same answers on both stores', async () => {
  const out = {};
  for (const s of STORES) {
    const api = ag(s);
    await api.ready;
    const ids = [];
    api.forEachNode((n) => ids.push(n.id));
    api.setGridOption('rowData', DATA().slice(0, 5));
    const after = [];
    api.forEachNode((n) => after.push(n.id));
    api.setGridOption('rowData', DATA());
    const node = api.getRowNode('T7');
    api.model.selection.select ? api.model.selection.select(['T2']) : null;
    out[s] = { ids: ids, after: after, t7: node && node.data && node.data.desk, rows: api.getDisplayedRowCount() };
  }
  assert.equal(out.client.ids.length, 18);
  assert.deepEqual(out.columnar, out.client);
});

test('AG adapter: a transaction by id gives the same counts on both stores', async () => {
  const res = {};
  for (const s of STORES) {
    const api = ag(s);
    await api.ready;
    res[s] = plain(api.applyTransaction({ add: [{ id: 'N1', desk: 'Equities', region: 'EMEA', mtm: 5 }], update: [Object.assign(DATA()[0], { mtm: -1 })], remove: [DATA()[1]] }));
  }
  assert.deepEqual(res.columnar, res.client);
});

test('tree data keeps the client rows, and says so: the default never picks columnar for a tree, and naming columnar for one is refused in words', () => {
  const cols = new G.ColumnModel(COLUMNS);
  const tree = { rows: DATA(), treeData: true, getDataPath: (r) => [r.desk, r.id] };
  const m = G.rowModelFor(tree, cols);
  assert.equal(m.constructor, G.ClientRowModel);
  assert.deepEqual(m.choice, { requested: 'default', name: 'client', reason: 'the default for these options' });
  assert.throws(() => G.rowModelFor(Object.assign({ rowModel: 'columnar' }, tree), cols), /no tree data/);
});

test('setRows with row objects (a page, a feed, the graph tables) replaces the rows on both stores and a cell reads the same', () => {
  const [a, b] = STORES.map((s) => G.createGridModel({ columns: COLUMNS, rows: [], rowModel: s, getRowId: (r) => r.id }));
  [a, b].forEach((m) => m.rowModel.setRows(DATA()));
  assert.equal(b.rowModelChoice.name, 'columnar');
  assert.equal(b.rowCount(), a.rowCount());
  for (let r = 0; r < a.rowCount(); r++) { for (let c = 0; c < COLUMNS.length; c++) { assert.equal(b.cellText(r, c), a.cellText(r, c)); } }
  assert.equal(b.cellText(0, 0), 'T1');
  b.rowModel.setRows(DATA().slice(0, 3));                                   // a smaller set replaces it
  assert.equal(b.rowCount(), 3);
});

test('a dataset\'s held row carries $i: a transaction with it makes no column of it and the grid still reads every row', () => {
  const m = G.createGridModel({ columns: COLUMNS, rows: DATA(), rowModel: 'columnar', getRowId: (r) => r.id });
  const copy = Object.assign({}, DATA()[0], { $i: 0, mtm: 12345 });      // a dataset's held row: its own fields and its place
  assert.ok('$i' in copy);
  m.applyTransaction({ update: [copy], add: [Object.assign({}, DATA()[1], { $i: 1, id: 'NEW' })], remove: [] });
  assert.equal(m.rowModel.table.names.includes('$i'), false);
  for (let r = 0; r < m.rowCount(); r++) { m.cellText(r, 0); }
  assert.equal(m.cellText(0, 4), '12,345');
});

test('rows that do not all have the same fields: a field only a later row has is a column, as on plain rows', () => {
  const rows = [{ id: 'a', n: 1 }, { id: 'b', n: 2, deg: 7 }, { id: 'c', deg: 9 }];
  const [a, b] = STORES.map((s) => G.createGridModel({ columns: [{ field: 'id' }, { field: 'n', type: 'number' }, { field: 'deg', type: 'number' }], rows: rows.map((r) => ({ ...r })), rowModel: s, getRowId: (r) => r.id }));
  for (let r = 0; r < 3; r++) { for (let c = 0; c < 3; c++) { assert.equal(b.cellText(r, c), a.cellText(r, c)); } }
  assert.equal(b.cellText(1, 2), '7');
});
