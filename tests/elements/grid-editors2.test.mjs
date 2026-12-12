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
/* Grid parity E26: editors II on the model. The large text and the date-time editors read their text, a column whose options are the host's to load
   still has a select, and the per-row rule sees the row and which cell. (The drawn editors, host editors and the options asked of the host are
   tested in a browser.) */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../elements/drishti-grid-model/src/drishti_index.js';

const col = (o) => Object.assign({ header: 'X', type: 'text' }, o);

test('the editors a column may name include large text and date-time; a column that loads its options has a select', () => {
  assert.equal(G.editorOf(col({ editor: 'largeText' })), 'largeText');
  assert.equal(G.editorOf(col({ editor: 'datetime' })), 'datetime');
  assert.equal(G.editorOf(col({ editor: 'mine' })), 'text');                                    // a host editor is the view's: the model keeps the type's own
  assert.equal(G.editorOf(col({ loadOptions: () => [] })), 'select');
});

test('a date and time is read to the minute (or the second), refused in words when it is not one', () => {
  const dt = col({ editor: 'datetime', header: 'When' });
  assert.deepEqual(G.parseCellText(dt, '2026-11-06 14:30'), { value: '2026-11-06T14:30', error: null });
  assert.deepEqual(G.parseCellText(dt, '2026-11-06T9:05:07'), { value: '2026-11-06T09:05:07', error: null });
  assert.match(G.parseCellText(dt, '2026-02-30 10:00').error, /not a date and time/);
  assert.match(G.parseCellText(dt, '2026-11-06 25:00').error, /not a date and time/);
  assert.equal(G.parseCellText(dt, '').value, null);
});

test('large text keeps its line breaks and trims its ends', () => {
  const lt = col({ editor: 'largeText' });
  assert.equal(G.parseCellText(lt, '  one\r\ntwo\rthree  ').value, 'one\ntwo\nthree');
});

test('the per-row rule is told the row and the cell; a loaded select takes a value outside col.options', () => {
  const seen = [];
  const g = G.createGridModel({ columns: [{ field: 'id' }, { field: 'note', editable: (r, ctx) => { seen.push(ctx); return r.live; } },
    { field: 'desk', editable: true, loadOptions: () => Promise.resolve(['Rates', 'FX']) }], rows: [{ id: 'A', note: 'x', live: true, desk: 'Rates' }, { id: 'B', note: 'y', live: false, desk: 'FX' }], getRowId: (r) => r.id });
  assert.equal(g.editing.canEdit(0, 1), true);
  assert.equal(g.editing.canEdit(1, 1), false);
  assert.deepEqual(seen[0], { rowId: 'A', colId: 'note', field: 'note', value: 'x' });
  const plan = g.editing.plan([{ r: 0, c: 2, value: 'Credit' }]);
  assert.deepEqual(plan.problems, []);                                                          // the host's list is the host's to check (validate)
});
