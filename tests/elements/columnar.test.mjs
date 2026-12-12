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
/* The columnar row model (drishti-grid-columnar) over the data kernels (drishti-data): the row-model kit run over it, the vectors and the kernels
   alone (bitmaps, ranks, the stable sort), and the model against the client model on the same generated data (values, order, filters, groups,
   figures, ids), including nulls, blanks, ties, a number stored as an Int32Array and a frame's typed arrays kept without a copy. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../elements/drishti-grid-model/src/drishti_index.js';
import * as D from '../../elements/drishti-data-core/src/drishti_index.js';
import { ColumnarRowModel } from '../../elements/drishti-grid-columnar/src/drishti_index.js';
import { runKit, ROWS, COLS, shown } from './row-model-kit.mjs';

runKit('columnar model (rows copied by column)', (rows, columns) => G.rowModelFor({ rowModel: 'columnar', rows: rows, getRowId: (r) => r.id }, columns));
runKit('columnar model (a table, ids from a column)', (rows, columns) => G.rowModelFor({ table: D.ColumnTable.fromRows(rows), idField: 'id' }, columns));

test('the columnar model is registered by name, picked by a table or a frame, and is the default for rows in the page (rowModel: client keeps plain rows)', () => {
  assert.ok(G.rowModelNames().includes('columnar'));
  const cols = new G.ColumnModel(COLS);
  assert.ok(G.rowModelFor({ rows: [] }, cols) instanceof ColumnarRowModel);
  assert.ok(G.rowModelFor({ rowModel: 'client', rows: [] }, cols).constructor === G.ClientRowModel);
  assert.ok(G.rowModelFor({ rows: [], treeData: true, getDataPath: (r) => [r.id] }, cols).constructor === G.ClientRowModel);
  assert.ok(G.rowModelFor({ rowModel: 'columnar', rows: [] }, cols) instanceof ColumnarRowModel);
  assert.ok(G.rowModelFor({ table: D.ColumnTable.fromRows(ROWS()) }, cols) instanceof ColumnarRowModel);
  assert.deepEqual(G.rowModelProblems(G.rowModelFor({ table: D.ColumnTable.fromRows(ROWS()) }, cols)), []);
});

test('vectors: numbers are a typed array, words a dictionary, nulls and blanks are kept apart', () => {
  const v = D.vectorOf((i) => [1.5, null, 3][i], 3);
  assert.ok(v instanceof D.NumberVector && v.data instanceof Float64Array);
  assert.deepEqual([0, 1, 2].map((i) => v.get(i)), [1.5, null, 3]);
  const w = D.vectorOf((i) => ['b', 'a', 'b', null, ''][i], 5);
  assert.ok(w instanceof D.DictVector);
  assert.deepEqual(w.dict, ['b', 'a', '']);
  assert.deepEqual(Array.from(w.codes), [0, 1, 0, -1, 2]);
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => w.get(i)), ['b', 'a', 'b', null, '']);
  const b = D.vectorOf((i) => [true, null, false][i], 3);
  assert.ok(b instanceof D.BoolVector);
  assert.deepEqual([0, 1, 2].map((i) => b.get(i)), [true, null, false]);
  assert.ok(D.vectorOf((i) => [1, 'x'][i], 2) instanceof D.ArrayVector);
  assert.ok(D.vectorOf((i) => [new Date(0)][i], 1) instanceof D.ArrayVector);
});

test('a frame\'s typed array is kept as it is (no copy), its nulls found, its words encoded', () => {
  const data = new Float64Array([3, 1, 2]);
  const frame = { names: ['n', 'm', 's'], length: 3, cols: {
    n: { data: data, get: (i) => data[i], type: 'number' },
    m: { data: new Int32Array([5, 6, 7]), get: (i) => (i === 1 ? null : [5, 6, 7][i]), type: 'number' },
    s: { data: ['x', 'y', 'x'], get: (i) => ['x', 'y', 'x'][i], type: 'text' } } };
  const t = D.ColumnTable.fromFrame(frame);
  assert.strictEqual(t.vector('n').data, data);
  assert.deepEqual(Array.from(t.vector('m').nulls), [0, 1, 0]);
  assert.deepEqual(t.vector('s').dict, ['x', 'y']);
  assert.deepEqual(t.rowView(1).toObject(), { n: 1, m: null, s: 'y' });
  assert.equal(JSON.stringify(t.rowView(2)), '{"n":2,"m":7,"s":"x"}');
});

test('bitmaps: set, test, and, count and the indexes of the set bits, across word edges', () => {
  const b = new D.BitSet(70), c = new D.BitSet(70);
  [0, 31, 32, 33, 63, 64, 69].forEach((i) => b.set(i));
  [31, 32, 64, 5].forEach((i) => c.set(i));
  assert.equal(b.count(), 7);
  assert.deepEqual(Array.from(b.toIndex()), [0, 31, 32, 33, 63, 64, 69]);
  assert.deepEqual(Array.from(b.and(c).toIndex()), [31, 32, 64]);
  const f = new D.BitSet(70, true);
  assert.equal(f.count(), 70);
  assert.equal(f.toIndex()[69], 69);
  assert.ok(f.has(69) && !new D.BitSet(70).has(69));
});

test('a word column is tested once per distinct word', () => {
  const v = D.vectorOf((i) => ['a', 'b', 'a', null, 'c', 'a'][i], 6);
  let calls = 0;
  const bits = D.columnBits(v, (x) => { calls++; return x === 'a'; });
  assert.deepEqual(Array.from(bits.toIndex()), [0, 2, 5]);
  assert.equal(calls, 4);                                                    // a, b, c and the null
});

test('the sort keeps blanks last either way and ties in the rows\' order', () => {
  const keys = new Float64Array([2, NaN, 1, 2, NaN, 0]);
  assert.deepEqual(Array.from(D.sortIndex(Uint32Array.from([0, 1, 2, 3, 4, 5]), [keys], [1])), [5, 2, 0, 3, 1, 4]);
  assert.deepEqual(Array.from(D.sortIndex(Uint32Array.from([0, 1, 2, 3, 4, 5]), [keys], [-1])), [0, 3, 2, 5, 1, 4]);
  const b = Float64Array.from([1, 1, 0, 0, 1, 0]);
  assert.deepEqual(Array.from(D.sortIndex(Uint32Array.from([0, 1, 2, 3, 4, 5]), [b, keys], [1, -1])), [3, 2, 5, 0, 1, 4]);
});

/** a seeded run of rows with nulls, blanks, repeated words and ties, and the columns for them */
function generated(n, seed) {
  let s = seed >>> 0;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const words = ['Rates', 'Credit', 'fx', 'Equities', 'Commodities', 'rates', 'Zeta', 'alpha 10', 'alpha 9'];
  const rows = Array.from({ length: n }, (_, i) => ({ id: 'id' + i, desk: rnd() < 0.05 ? null : words[Math.floor(rnd() * words.length)], book: 'B' + Math.floor(rnd() * 40),
    qty: rnd() < 0.1 ? null : Math.floor(rnd() * 20) - 5, px: rnd() < 0.05 ? null : Math.round(rnd() * 100000) / 100, live: rnd() < 0.5, note: rnd() < 0.3 ? '' : 'n' + Math.floor(rnd() * 9) }));
  const columns = [{ field: 'id' }, { field: 'desk' }, { field: 'book' }, { field: 'qty', type: 'number', aggFunc: 'sum' }, { field: 'px', type: 'number', aggFunc: 'avg' },
    { field: 'live' }, { field: 'note' }];
  return { rows: rows, columns: columns };
}
const leafIds = (m) => { const out = []; for (let i = 0; i < m.rowCount(); i++) { const x = m.rowAt(i); out.push(x.kind === 'leaf' ? x.id : 'g:' + x.path.join('/') + ':' + x.count + ':' + JSON.stringify(x.aggregates)); } return out; };

test('the columnar model shows what the client model shows, on generated data: every sort, every filter, groups with their figures', async () => {
  const { rows, columns } = generated(2500, 7);
  const mk = (kind) => { const cm = new G.ColumnModel(columns); return kind === 'client' ? new G.ClientRowModel({ columns: cm, rows: rows, getRowId: (r) => r.id }) : new ColumnarRowModel({ columns: cm, rows: rows, idField: 'id' }); };
  const a = mk('client'), b = mk('columnar');
  assert.deepEqual(leafIds(b), leafIds(a));
  const steps = [
    (m) => m.setSortModel([{ colId: 'qty', sort: 'asc' }]), (m) => m.setSortModel([{ colId: 'desk', sort: 'desc' }, { colId: 'px', sort: 'asc' }]),
    (m) => m.setSortModel([{ colId: 'note', sort: 'asc' }, { colId: 'live', sort: 'desc' }, { colId: 'id', sort: 'desc' }]),
    (m) => { m.setSortModel([]); m.setFilterModel({ desk: { type: 'text', op: 'contains', value: 'ra' } }); },
    (m) => m.setFilterModel({ qty: { type: 'number', op: 'between', value: 0, valueTo: 8 }, desk: { type: 'set', values: ['Credit', null] } }),
    (m) => m.setFilterModel({ note: { type: 'blank', op: 'blank' }, px: { type: 'number', op: 'gt', value: 400 } }),
    (m) => { m.setFilterModel({}); m.setQuickFilter('alpha n3'); }, (m) => { m.setQuickFilter(''); m.setGrouping({ rowGroupCols: ['desk'] }); m.expandToLevel(Infinity); },
    (m) => { m.setGrouping({ rowGroupCols: ['desk', 'book'] }); m.setSortModel([{ colId: 'qty', sort: 'desc' }]); m.expandToLevel(1); },
    (m) => { m.setFilterModel({ live: { type: 'set', values: [true] } }); }
  ];
  for (const step of steps) { step(a); step(b); assert.deepEqual(leafIds(b), leafIds(a)); assert.equal(b.rowCount(), a.rowCount()); assert.equal(b.filteredCount(), a.filteredCount()); }
  assert.equal(b.indexOfId('id77'), a.indexOfId('id77'));
  assert.deepEqual(b.members('desk', 50), a.members('desk', 50));
});

test('the columnar model holds no object per row: its rows are the numbers, a row is a view made when asked', () => {
  const { rows, columns } = generated(3000, 3);
  const m = new ColumnarRowModel({ columns: new G.ColumnModel(columns), rows: rows, idField: 'id' });
  assert.ok(m.rows instanceof Uint32Array);
  assert.equal(m.idsBuilt, null);                                              // no id is held until one is looked up
  const x = m.rowAt(5);
  assert.equal(x.row.id, 'id5');
  assert.equal(x.row.qty, rows[5].qty);
  assert.equal(m.indexOfId('id9'), 9);
  assert.ok(m.idsBuilt instanceof Map);
  assert.equal(m.capabilities.write, 'here');                                  // a transaction makes the columns again from the rows as they are after it
  assert.equal(typeof m.applyTransaction, 'function');
  assert.throws(() => new ColumnarRowModel({ columns: new G.ColumnModel(columns), rows: rows, treeData: true, getDataPath: () => [] }), /no tree data/);
  assert.ok(m.bytes() < 3000 * 7 * 9);
});

test('a column with a value getter or a field the table lacks is read through the row view', async () => {
  const rows = ROWS();
  const columns = new G.ColumnModel([{ field: 'id' }, { field: 'desk' }, { colId: 'big', field: 'big', valueGetter: (r) => r.qty * 2, type: 'number' }, { field: 'qty', type: 'number' }]);
  const m = new ColumnarRowModel({ columns: columns, rows: rows, idField: 'id' });
  m.setSortModel([{ colId: 'big', sort: 'desc' }]);
  const first = (await shown(m))[0];
  assert.equal(first.row.qty, Math.max(...rows.map((r) => r.qty)));
  m.setFilterModel({ big: { type: 'number', op: 'gt', value: 100 } });
  assert.deepEqual((await shown(m)).map((x) => x.row.qty > 50), (await shown(m)).map(() => true));
});

// ---- the row-model choice: columnar is the default, client plain rows, auto decides, the choice is visible (owner 2026-12-06) ----
test('rowModel auto: plain rows under the limit, columnar for many rows with repeated words, plain rows when the words are mostly unique, a tree or a datasource', () => {
  const cols = new G.ColumnModel(COLS);
  const many = (n, word) => Array.from({ length: n }, (_, i) => ({ id: 'r' + i, desk: word(i), qty: i }));
  const pick = (o) => G.rowModelFor(Object.assign({ rowModel: 'auto' }, o), cols);
  let m = pick({ rows: many(100, () => 'a') });
  assert.equal(m.choice.name, 'client'); assert.match(m.choice.reason, /100 rows, under 5000/); assert.equal(m.choice.requested, 'auto');
  m = pick({ rows: many(6000, (i) => 'w' + (i % 5)) });
  assert.equal(m.choice.name, 'columnar'); assert.ok(m instanceof ColumnarRowModel);
  m = pick({ rows: many(6000, (i) => 'w' + i) });
  assert.equal(m.choice.name, 'client'); assert.match(m.choice.reason, /mostly unique/);
  m = pick({ rows: many(6000, (i) => 'w' + (i % 5)), autoRows: 10 });
  assert.equal(m.choice.name, 'columnar');
  m = pick({ rows: many(6000, () => 'a'), treeData: true, getDataPath: (r) => [r.id] });
  assert.equal(m.choice.name, 'client');
  m = pick({ datasource: G.memoryDatasource([]) });
  assert.equal(m.choice.name, 'server');
  assert.equal(G.rowModelFor({ rows: [] }, cols).choice.requested, 'default');
  assert.equal(G.rowModelFor({ rowModel: 'client', rows: [] }, cols).choice.name, 'client');
  assert.equal(G.createGridModel({ columns: COLS, rows: ROWS(), rowModel: 'auto' }).rowModelChoice.name, 'client');
});

// ---- parity: one grid model, the same operations on both stores, the same answers ----
for (const [name, extra] of [['client rows', { rowModel: 'client' }], ['columnar rows', { rowModel: 'columnar' }]]) {
  test('the grid model over ' + name + ' answers sort, filter, group and a transaction the same way', async () => {
    const g = G.createGridModel(Object.assign({ columns: COLS, rows: ROWS(), getRowId: (r) => r.id }, extra));
    const rm = g.rowModel;
    assert.equal(g.rowModelChoice.name, extra.rowModel);
    rm.setSortModel([{ colId: 'qty', sort: 'desc' }, { colId: 'id', sort: 'asc' }]);
    rm.setFilterModel({ desk: { type: 'text', op: 'equals', value: 'fx' } });
    const got = (await shown(rm)).filter((x) => x.kind === 'leaf').map((x) => x.id);
    const ref = ROWS().filter((r) => r.desk === 'FX').sort((a, b) => b.qty - a.qty || a.id.localeCompare(b.id)).map((r) => r.id);
    assert.deepEqual(got, ref);
    const r = g.applyTransaction({ update: [Object.assign({}, ROWS()[2], { qty: 99999 })], add: [{ id: 'z9', desk: 'FX', ccy: 'USD', name: 'Z', qty: 1, price: 1, note: null }] });
    assert.equal(r.updated, 1); assert.equal(r.added, 1);
    const after = (await shown(rm)).filter((x) => x.kind === 'leaf').map((x) => x.id);
    assert.equal(after[0], 'r02'); assert.equal(after[after.length - 1], 'z9');
  });
}

test('rows that are a frame\'s row views make a table without the view\'s place ($i) as a column', () => {
  const fr = D.fromJson({ columns: ['ID', 'QTY'], rows: [['a', 1], ['b', 2]] });
  const t = D.ColumnTable.fromRows(fr.toGrid({ id: 'ID' }).rows);
  assert.deepEqual(t.names, ['ID', 'QTY']);
  assert.equal(t.rowView(1).QTY, 2);
});
