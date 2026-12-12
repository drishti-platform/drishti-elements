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
/* The floating filter row (E24, no page): what a typed text means by the column's type, and applying it to a model. */
/* The advanced filter and find in the grid (E25, no page): the text form, its tree, the test of rows, the cells a find walks. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../elements/drishti-grid-model/src/drishti_index.js';

const COLS = [{ field: 'id' }, { field: 'desk', header: 'Desk' }, { field: 'qty', header: 'Qty', type: 'number' }, { field: 'trader', header: 'Trader name' }];
const ROWS = [
  { id: 'R1', desk: 'RATES', qty: 10, trader: 'A. Rao' }, { id: 'R2', desk: 'FX', qty: -7, trader: 'B. Lee' }, { id: 'R3', desk: 'FX', qty: 2, trader: 'C. Rao' },
  { id: 'R4', desk: 'RATES', qty: 3, trader: null }, { id: 'R5', desk: 'CREDIT', qty: 8, trader: 'D. Kim' }];
const grid = () => G.createGridModel({ columns: COLS, rows: ROWS.map((r) => Object.assign({}, r)), getRowId: (r) => r.id });
const ids = (g) => { const out = []; for (let i = 0; i < g.rowCount(); i++) { out.push(g.idAt(i)); } return out; };

test('the text becomes a tree and the tree the same text again', () => {
  const g = grid();
  const t = G.parseAdvanced("Desk = 'RATES' AND (Qty > 5 OR Qty < -5) AND NOT [Trader name] contains ao", g.columns);
  assert.equal(t.join, 'and');
  assert.equal(t.conditions.length, 3);
  assert.equal(t.conditions[1].join, 'or');
  assert.equal(t.conditions[2].not, true);
  assert.equal(G.formatAdvanced(t, g.columns), "Desk = RATES AND (Qty > 5 OR Qty < -5) AND NOT [Trader name] contains ao");
  assert.deepEqual(G.parseAdvanced(G.formatAdvanced(t, g.columns), g.columns), t);
});

test('forms: in, between, is blank, not in', () => {
  const g = grid();
  assert.deepEqual(G.parseAdvanced('desk in (FX, CREDIT)', g.columns), { column: 'desk', op: 'in', values: ['FX', 'CREDIT'] });
  assert.deepEqual(G.parseAdvanced('qty between 2 and 8', g.columns), { column: 'qty', op: 'between', value: '2', valueTo: '8' });
  assert.deepEqual(G.parseAdvanced('[Trader name] is not blank', g.columns), { column: 'trader', op: 'notBlank' });
  assert.equal(G.parseAdvanced('', g.columns), null);
});

test('a bad text says what is wrong and changes nothing', () => {
  const g = grid();
  assert.match((() => { try { G.parseAdvanced('nope = 1', g.columns); } catch (e) { return e.message; } })(), /no column "nope"/);
  assert.match((() => { try { G.parseAdvanced('qty > abc', g.columns); } catch (e) { return e.message; } })(), /not a number/);
  assert.match((() => { try { G.parseAdvanced('(qty > 1', g.columns); } catch (e) { return e.message; } })(), /not closed/);
  const r = g.setAdvancedFilter('qty >');
  assert.equal(r.ok, false);
  assert.equal(g.rowCount(), 5);
});

test('the filter narrows the rows beside the column filters, and clears', () => {
  const g = grid();
  assert.equal(g.setAdvancedFilter("desk = FX OR qty >= 8").ok, true);
  assert.deepEqual(ids(g), ['R1', 'R2', 'R3', 'R5']);
  g.setFilterModel({ qty: { type: 'number', op: 'gt', value: 0 } });
  assert.deepEqual(ids(g), ['R1', 'R3', 'R5']);
  assert.equal(g.advancedText(), 'desk = FX OR qty >= 8'.replace('desk', 'Desk').replace('qty', 'Qty'));
  assert.equal(g.setAdvancedFilter('desk not in (FX)').ok, true);
  assert.deepEqual(ids(g), ['R1', 'R4', 'R5']);
  g.setAdvancedFilter(null);
  assert.equal(g.getAdvancedFilter(), null);
  assert.equal(g.rowCount(), 4);                                       // the column filter alone: qty > 0
});

test('findCells walks the shown cells in reading order, case and accents ignored', () => {
  const g = grid();
  assert.deepEqual(g.findCells('rao'), [{ row: 0, col: 3 }, { row: 2, col: 3 }]);
  assert.equal(g.findCells('  ').length, 0);
  assert.equal(g.findCells('fx').length, 2);
});
