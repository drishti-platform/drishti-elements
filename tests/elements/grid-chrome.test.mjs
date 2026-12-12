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
/* The side bar's and the extras' pure parts (grid parity E20, E35), no page: the widths of size to fit, the built-in status panels, a column's tooltip
   words and the notes store. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../elements/drishti-grid-model/src/drishti_index.js';
import * as C from '../../elements/drishti-grid-chrome/src/drishti_index.js';

const model = () => G.createGridModel({ columns: [{ field: 'id' }, { field: 'qty', type: 'number', tooltipField: 'tip' }, { field: 'mtm', type: 'number', tooltip: (v, r) => (v > 10 ? 'big ' + r.id : null) }],
  rows: [{ id: 'a', qty: 1, mtm: 20, tip: 'T-a' }, { id: 'b', qty: 2, mtm: 5, tip: '' }, { id: 'c', qty: 3, mtm: 1 }], getRowId: (r) => r.id });

test('size to fit shares the room in proportion, within each limit, and the widths add up', () => {
  const w = C.fitWidths([{ id: 'a', width: 100 }, { id: 'b', width: 200 }, { id: 'c', width: 100 }], 800);
  assert.deepEqual(w, { a: 200, b: 400, c: 200 });
  const lim = C.fitWidths([{ id: 'a', width: 100, maxWidth: 150 }, { id: 'b', width: 100 }], 600);
  assert.equal(lim.a, 150);
  assert.equal(lim.b, 450, 'the one at its limit gives its surplus to the other');
  const min = C.fitWidths([{ id: 'a', width: 100, minWidth: 90 }, { id: 'b', width: 900 }], 300);
  assert.ok(min.a >= 90);
  assert.deepEqual(C.fitWidths([], 500), {});
  assert.deepEqual(C.fitWidths([{ id: 'a', width: 50 }], 0), {});
});

test('status panels: rows, selected and filtered say nothing when there is nothing to say', () => {
  const m = model();
  assert.equal(C.panelText('rows', m), '3 rows');
  assert.equal(C.panelText('selected', m), '');
  m.selection.selectAll(['a', 'b']);
  assert.equal(C.panelText('selected', m), '2 selected');
  assert.equal(C.panelText('filtered', m), '');
  m.setFilterModel({ qty: { type: 'number', op: 'gte', value: 2 } });
  assert.equal(C.panelText('rows', m), '2 rows');
  assert.equal(C.panelText('filtered', m), '2 of 3 rows');
  assert.equal(C.panelText('nope', m), '');
});

test('a column tooltip: a string, a function of the value and the row, a field of the row; nothing for empty', () => {
  const m = model(), cols = m.columns.all();
  assert.equal(C.tooltipFor(cols[1], 1, { tip: 'T-a' }), 'T-a');
  assert.equal(C.tooltipFor(cols[1], 2, { tip: '' }), null);
  assert.equal(C.tooltipFor(cols[2], 20, { id: 'a' }), 'big a');
  assert.equal(C.tooltipFor(cols[2], 5, { id: 'b' }), null);
  assert.equal(C.tooltipFor(Object.assign({}, cols[0], { tooltip: 'words' }), 'x', {}), 'words');
  assert.equal(C.tooltipFor(Object.assign({}, cols[0], { tooltip: () => { throw new Error('x'); } }), 'x', {}), null, 'a host function that fails gives no tooltip');
});

test('the notes store: set, get, remove with empty text, a copy out, load', () => {
  const n = C.notesStore({ a: { qty: 'check' } });
  assert.equal(n.get('a', 'qty'), 'check');
  n.set('a', 'mtm', 'second'); n.set('b', 'qty', 'third');
  assert.deepEqual(n.all(), { a: { qty: 'check', mtm: 'second' }, b: { qty: 'third' } });
  n.set('a', 'qty', ''); n.set('b', 'qty', null);
  assert.deepEqual(n.all(), { a: { mtm: 'second' } });
  const copy = n.all(); copy.a.mtm = 'changed';
  assert.equal(n.get('a', 'mtm'), 'second', 'the copy is a copy');
  n.load({ z: { q: 'x', r: '' } });
  assert.deepEqual(n.all(), { z: { q: 'x' } });
});
