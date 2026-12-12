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
/* Grid parity E10: aggregation depth. The median and the percentiles (p0..p100) and the weighted average computed from the members (a total from its own
   members, never from other figures), a figure over the filtered or the selected rows, and the groups in the order of their figures when the sort is on a value
   column; the same on the client and the columnar model. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../elements/drishti-grid-model/src/drishti_index.js';
import * as V from '../../elements/drishti-values/src/drishti_index.js';
import '../../elements/drishti-grid-columnar/src/drishti_index.js';

const rows = [
  { id: 'a1', desk: 'A', px: 10, qty: 1 }, { id: 'a2', desk: 'A', px: 20, qty: 1 }, { id: 'a3', desk: 'A', px: 40, qty: 2 },
  { id: 'b1', desk: 'B', px: 100, qty: 5 }, { id: 'b2', desk: 'B', px: 200, qty: 1 },
  { id: 'c1', desk: 'C', px: 1, qty: 1 }
];
const cols = (extra) => [{ field: 'id' }, { field: 'desk' }, Object.assign({ field: 'px', type: 'number', aggFunc: 'median' }, extra || {}), { field: 'qty', type: 'number', aggFunc: 'sum' }];
const mk = (model, extra, o) => { const g = G.createGridModel(Object.assign({ columns: cols(extra), rows: rows.map((r) => Object.assign({}, r)), getRowId: (r) => r.id, rowModel: model }, o || {})); g.setRowGroups(['desk']); return g; };

test('median and percentiles: by linear ranks, from the members', () => {
  assert.equal(V.aggregate([1, 2, 3, 4], 'median'), 2.5);
  assert.equal(V.aggregate([10, 20, 40], 'p50'), 20);
  assert.equal(V.aggregate([0, 100], 'p95'), 95);
  assert.equal(V.aggregate([5], 'p99'), 5);
  assert.equal(V.aggregate([], 'median'), null);
  assert.equal(V.aggFunc('p101'), null); assert.equal(V.aggFunc('pxx'), null);
  const f = V.aggFunc('p90'), m = f.merge(f.add(f.init(), 1), f.add(f.init(), 3));         // a total merges its members' own states
  assert.equal(f.result(m), 2.8);
});

for (const model of ['client', 'columnar']) {
  test('groups carry the median and a weighted average from their members (' + model + ')', () => {
    const g = mk(model, null, null);
    const by = (k) => g.rowModel.groupByKey.get(k).aggregates.px;
    assert.equal(by('A'), 20); assert.equal(by('B'), 150); assert.equal(by('C'), 1);
    const w = mk(model, { aggFunc: 'wavg', aggWeight: 'qty' });
    const wb = (k) => w.rowModel.groupByKey.get(k).aggregates.px;
    assert.equal(wb('A'), (10 + 20 + 80) / 4); assert.equal(wb('B'), (500 + 200) / 6);
    const nw = mk(model, { aggFunc: 'wavg' });                                                 // no weight column named: the server's figure
    assert.equal(nw.rowModel.groupByKey.get('A').serverCols.indexOf('px') >= 0, true);
  });

  test('the groups follow the order of a figure when the sort is on a value column (' + model + ')', () => {
    const g = mk(model, null, null);
    g.rowModel.expandToLevel(0);
    const order = () => { const o = []; for (let i = 0; i < g.rowCount(); i++) { o.push(g.rowAt(i).key !== undefined ? g.rowAt(i).key : g.rowAt(i).value); } return o; };
    g.setSortModel([{ colId: 'qty', sort: 'desc' }]);
    assert.deepEqual(order(), ['B', 'A', 'C']);                                               // 6, 4, 1
    g.setSortModel([{ colId: 'px', sort: 'asc' }]);
    assert.deepEqual(order(), ['C', 'A', 'B']);                                               // 1, 20, 150
  });
}

test('a figure over the filtered rows and over the selected rows', () => {
  const g = mk('client');
  assert.equal(g.aggregateOver('px', 'median'), 30);                                           // all six: 1 10 20 40 100 200 -> (20 + 40) / 2
  g.setFilterModel({ desk: { type: 'set', values: ['A'] } });
  assert.equal(g.aggregateOver('qty', 'sum'), 4);
  g.selection.selectAll(['a1', 'a3']);
  assert.equal(g.aggregateOver('qty', 'sum', 'selected'), 3);
  assert.equal(g.aggregateOver('px', 'p100', 'selected'), 40);
  assert.equal(g.aggregateOver('px', 'nosuch'), null);
});
