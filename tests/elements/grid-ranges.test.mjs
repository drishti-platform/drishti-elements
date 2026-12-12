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
/* Ranges II (no page): Ctrl+Shift+arrows to the edge of the data, a whole column or row as a range, selectRange and getRanges. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../elements/drishti-grid-model/src/drishti_index.js';

const COLS = [{ field: 'id' }, { field: 'a', type: 'number' }, { field: 'b', type: 'number' }, { field: 'c', type: 'number' }];
const ROWS = [
  { id: 'R0', a: 1, b: 1, c: null }, { id: 'R1', a: 2, b: null, c: null }, { id: 'R2', a: 3, b: null, c: 5 },
  { id: 'R3', a: null, b: null, c: 6 }, { id: 'R4', a: 5, b: 5, c: 7 }, { id: 'R5', a: 6, b: 6, c: 8 }];
const grid = () => G.createGridModel({ columns: COLS, rows: ROWS.map((r) => Object.assign({}, r)), getRowId: (r) => r.id });
const key = (g, k, o) => g.key(Object.assign({ key: k, ctrlKey: true, shiftKey: true, metaKey: false, altKey: false }, o));

test('edgeOf: the end of a filled run, the next filled cell after a gap, the edge of the grid', () => {
  const g = grid();
  assert.deepEqual(g.edgeOf(0, 1, 1, 0), { row: 2, col: 1 });     // a: 1, 2, 3 then a gap
  assert.deepEqual(g.edgeOf(2, 1, 1, 0), { row: 4, col: 1 });     // from the run's end over the gap to the next filled cell
  assert.deepEqual(g.edgeOf(4, 1, 1, 0), { row: 5, col: 1 });
  assert.deepEqual(g.edgeOf(5, 1, 1, 0), { row: 5, col: 1 });     // at the edge: stays
  assert.deepEqual(g.edgeOf(0, 3, 1, 0), { row: 2, col: 3 });     // empty start: the next filled cell
  assert.deepEqual(g.edgeOf(1, 2, 0, -1), { row: 1, col: 1 });    // left from an empty cell to a filled one
});

test('Ctrl+Shift+ArrowDown stretches the range to the edge of the data and Shift keeps the anchor', () => {
  const g = grid();
  g.navigator.setFocus(0, 1); g.selection.startRange(0, 1);
  const o = key(g, 'ArrowDown');
  assert.equal(o.handled, true);
  assert.deepEqual(g.getRanges(), [{ r1: 0, r2: 2, c1: 1, c2: 1 }]);
  key(g, 'ArrowDown');
  assert.deepEqual(g.getRanges(), [{ r1: 0, r2: 4, c1: 1, c2: 1 }]);
  key(g, 'ArrowRight');
  assert.equal(g.getRanges()[0].c2 >= 2, true);
});

test('Ctrl+Space selects the column; selectColumn, selectRowCells, selectRange and Ctrl adds', () => {
  const g = grid();
  g.navigator.setFocus(2, 2);
  g.key({ key: ' ', ctrlKey: true, shiftKey: false, metaKey: false, altKey: false });
  assert.deepEqual(g.getRanges(), [{ r1: 0, r2: 5, c1: 2, c2: 2 }]);
  g.selectRowCells(3);
  assert.deepEqual(g.getRanges(), [{ r1: 3, r2: 3, c1: 0, c2: 3 }]);
  g.selectColumn(1, { ctrl: true });
  assert.equal(g.getRanges().length, 2);
  assert.equal(g.selectColumn(9), null);
  assert.deepEqual(g.selectRange(4, 3, 1, 0), { r1: 1, r2: 4, c1: 0, c2: 3 });
  assert.equal(g.selection.inRange(2, 2), true);
  assert.equal(g.getRanges()[0] !== g.selection.ranges[0], true);   // copies
});

test('rowNumbers: a pinned column of the row places, whole-row selection leaves it out, a group row has none', () => {
  const g = G.createGridModel({ columns: COLS, rows: ROWS.map((r) => Object.assign({}, r)), getRowId: (r) => r.id, rowNumbers: true });
  const cols = g.shownColumns();
  assert.equal(cols[0].rowNumber, true);
  assert.equal(cols[0].pinned, 'left');
  assert.equal(g.cellValue(0, 0), 1);
  assert.equal(g.cellText(3, 0), '4');
  g.selectRowCells(2, {});
  assert.deepEqual(g.getRanges()[0], { r1: 2, c1: 1, r2: 2, c2: 4 });
  g.sortBy && g.sortBy('a', 'desc');
  assert.equal(g.cellValue(1, 0), 2);                        // the place in the view, not the row's id
});
