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
/* Grid parity E30 and E31 (the pure halves): the chart spec of a pivot answer (categories, series, figures the answer's own, a gap for a figure the server
   owes), the member filters a mark stands for, and the chart spec of a range of cells. The docked chart in a browser is the browser test's. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../elements/drishti-grid-model/src/drishti_index.js';
import * as C from '../../elements/drishti-grid-charts/src/drishti_index.js';

const COLS = [{ field: 'desk' }, { field: 'ccy' }, { field: 'book' }, { field: 'qty', type: 'number' }, { field: 'price', type: 'number' }, { field: 'var', type: 'number', additive: false, measure: 'var(99, 1d)' }];
function rows(n) {
  const D = ['Rates', 'Credit', 'FX'], K = ['USD', 'EUR'], B = ['b1', 'b2'];
  return Array.from({ length: n }, (_, i) => ({ id: 'r' + i, desk: D[i % 3], ccy: K[i % 2], book: B[i % 2 === 0 ? 0 : 1], qty: i % 7, price: (i % 5) * 1.5, var: i % 4 }));
}
const grid = () => {
  const g = G.createGridModel({ columns: COLS, rows: rows(60), getRowId: (r) => r.id });
  g.wells.drop('desk', 'rows'); g.wells.drop('ccy', 'columns'); g.wells.drop('qty', 'values');
  return g;
};

test('a pivot answer is a bar chart: the rows are the categories, the columns the series, the figures the answer\'s', async () => {
  const g = grid();
  await g.setPivotMode(true);
  const b = C.pivotChartSpec(g.answer);
  assert.equal(b.spec.kind, 'bar');
  assert.deepEqual(b.spec.data.rows.map((r) => r.category).sort(), ['Credit', 'FX', 'Rates']);
  assert.deepEqual(b.members.names, ['EUR', 'USD']);
  const fx = b.spec.data.rows.find((r) => r.category === 'FX');
  assert.equal(fx.USD, G.cellValue(g.answer, 'FX', 'USD', g.answer.measures[0].label).value);
  assert.deepEqual(b.spec.series.map((s) => s.field), ['EUR', 'USD']);
  assert.equal(C.pivotChartSpec(g.answer, { kind: 'pie' }).spec.kind, 'pie');
  assert.equal(C.pivotChartSpec(g.answer, { kind: 'nonsense' }).spec.kind, 'bar');
});

test('no column dimension: one series, the grand total; a level deeper; a non-additive figure the server owes is a gap', async () => {
  const g = grid();
  g.wells.drop('ccy', 'rows'); g.wells.drop('var', 'values');
  await g.setPivotMode(true);
  await g.expandPivotTo('rows', 2);
  const one = C.pivotChartSpec(g.answer, { level: 2 });
  assert.equal(one.choice.level, 2);
  assert.ok(one.spec.data.rows.length >= 6, 'desk and currency members');
  assert.equal(one.levels, 2);
  const v = C.pivotChartSpec(g.answer, { measure: g.answer.measures.find((m) => m.server).label });
  assert.ok(v.spec.data.rows.every((r) => Object.keys(r).filter((k) => k !== 'category' && k !== '__row').every((k) => r[k] === null)), 'no figure is made here');
  assert.equal(C.pivotChartSpec(null).spec, null);
});

test('a mark stands for the members of its row and its series', async () => {
  const g = grid();
  await g.setPivotMode(true);
  const b = C.pivotChartSpec(g.answer);
  const row = b.spec.data.rows.find((r) => r.category === 'Rates');
  assert.deepEqual(C.markFilters({ rows: [row], series: 'USD' }, b.members), { desk: 'Rates', ccy: 'USD' });
  assert.deepEqual(C.markFilters({ rows: [row], series: 'nothing' }, b.members), { desk: 'Rates' });
});

test('a range of cells is a table chart: headings, values as they are, the rows capped', () => {
  const g = G.createGridModel({ columns: COLS, rows: rows(900), getRowId: (r) => r.id });
  g.selection.startRange(0, 0);
  g.selection.extendRange(4, 4);
  const r = C.lastRange(g);
  assert.deepEqual(r, { r1: 0, r2: 4, c1: 0, c2: 4 });
  const b = C.rangeChartSpec(g, r);
  assert.equal(b.choice.x, 'desk');
  assert.deepEqual(b.choice.series, ['qty', 'price']);
  assert.equal(b.spec.data.rows.length, 5);
  const big = C.rangeTable(g, { r1: 0, r2: 899, c1: 3, c2: 4 });
  assert.equal(big.rows.length, C.RANGE_CHART_ROWS);
  assert.equal(big.truncated, 900 - C.RANGE_CHART_ROWS);
  assert.equal(C.rangeChartSpec(g, r, { kind: 'line', series: ['price'] }).choice.series[0], 'price');
  g.selection.clearRanges();
  assert.equal(C.lastRange(g), null);
});
