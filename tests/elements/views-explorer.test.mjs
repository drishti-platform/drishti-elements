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
/* The explorer's logic without a page (Rachana 1.7 `pivot`, mock-up 3 option A): which panels ask for it, the fields a reader may regroup by, and the chart read from
   the grid's own pivot answer (nothing added up). The bar, the switch and the live follow are tested in a browser (tests/test_views_explorer_browser.py). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { asksExplorer, explorerFields, pivotChart, chartSpecOf, EXPLORER_VIEWS } from '../../elements/drishti-views-makers/src/drishti_makers.js';

test('a live panel with a pivot asks for the explorer; a grid only when its pivot uses a word of 1.7', () => {
  assert.equal(asksExplorer('live', { pivot: {} }), true);
  assert.equal(asksExplorer('live', {}), false);
  assert.equal(asksExplorer('grid', { pivot: { rows: ['a'], values: [{ field: 'q' }] } }), false);
  assert.equal(asksExplorer('grid', { pivot: { rows: ['a'], chart: 'bar' } }), true);
  assert.equal(asksExplorer('grid', { pivot: { fields: ['a'] } }), true);
  assert.equal(asksExplorer('grid', { pivot: { heat: true } }), true);
  assert.deepEqual(EXPLORER_VIEWS, ['grid', 'chart', 'both']);
});

test('the fields to regroup by: the pivot\'s fields, else the columns that are not figures; a value is not a group', () => {
  const field = (n) => ({ qty: { type: 'number' }, desk: { type: 'string' }, ccy: { type: 'string' } }[n]);
  assert.deepEqual(explorerFields({ columns: [{ field: 'desk' }, { field: 'qty' }, { field: 'ccy' }], pivot: {} }, field), ['desk', 'ccy']);
  assert.deepEqual(explorerFields({ columns: [], pivot: { fields: ['desk', 'qty', 'desk'], values: [{ field: 'qty' }] } }, field), ['desk']);
});

const entry = (key, label, depth, kind) => ({ key: key, label: label, depth: depth, kind: kind });
const answer = () => ({
  measures: [{ label: 'sum(qty)' }],
  rows: [entry('A', 'Rates', 1, 'node'), entry('B', 'FX', 1, 'node'), entry('', 'Grand total', 0, 'grand')],
  columns: [entry('U', 'USD', 1, 'node'), entry('E', 'EUR', 1, 'node'), entry('', 'Grand total', 0, 'grand')],
  cells: { 'A|U': { values: { 'sum(qty)': 10 } }, 'A|E': { values: { 'sum(qty)': 20 } }, 'B|U': { values: { 'sum(qty)': 5 } }, 'A|': { values: { 'sum(qty)': 30 } }, 'B|': { values: { 'sum(qty)': 5 } } }
});

test('the chart is the pivot\'s own figures: the first row level on x, the first column level as the series', () => {
  const pc = pivotChart(answer(), 'bar');
  assert.deepEqual(pc.x, ['Rates', 'FX']);
  assert.deepEqual(pc.series, [{ name: 'USD', values: [10, 5] }, { name: 'EUR', values: [20, null] }]);
  assert.equal(pc.kind, 'bar');
  assert.equal(pivotChart(answer(), 'line').kind, 'line');
  assert.equal(pivotChart(answer(), 'surprise').kind, 'bar');
});

test('with no column field the one series is the grand total; nothing to draw is null', () => {
  const a = answer();
  a.columns = [entry('', 'Grand total', 0, 'grand')];
  const pc = pivotChart(a, 'bar');
  assert.deepEqual(pc.series, [{ name: 'sum(qty)', values: [30, 5] }]);
  assert.equal(pivotChart({ measures: [], rows: [], columns: [], cells: {} }, 'bar'), null);
  assert.equal(pivotChart(null, 'bar'), null);
  a.rows = [entry('', 'Grand total', 0, 'grand')];
  assert.equal(pivotChart(a, 'bar'), null);
});

test('the spec drishti-chart draws: bars or lines of the series, a heatmap of (x, series, figure)', () => {
  const pc = pivotChart(answer(), 'bar');
  const s = chartSpecOf(pc, 'Explorer');
  assert.equal(s.kind, 'bar');
  assert.deepEqual(s.data.rows, [{ x: 'Rates', s0: 10, s1: 20 }, { x: 'FX', s0: 5, s1: null }]);
  assert.deepEqual(s.series, [{ field: 's0', name: 'USD' }, { field: 's1', name: 'EUR' }]);
  const hm = chartSpecOf(pivotChart(answer(), 'heatmap'), '');
  assert.equal(hm.kind, 'heatmap');
  assert.deepEqual(hm.data.rows, [{ x: 'Rates', y: 'USD', v: 10 }, { x: 'FX', y: 'USD', v: 5 }, { x: 'Rates', y: 'EUR', v: 20 }]);
});
