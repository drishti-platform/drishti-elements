// Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>. All rights reserved.
// Drishti Elements. Proprietary: see the LICENSE file at the root of this repository.
/* Batch editing (E27, on the model): edits stay unsaved until commitBatch, per row too; discard puts the old values back; what the rules refuse is listed. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../elements/drishti-grid-model/src/drishti_index.js';

const COLS = [{ field: 'id' }, { field: 'qty', type: 'number', editable: true, min: 0 }, { field: 'desk', editable: true, required: true }];
const make = (o) => G.createGridModel({ columns: COLS, rows: [{ id: 'a', qty: 1, desk: 'FX' }, { id: 'b', qty: 2, desk: 'IR' }], getRowId: (r) => r.id, editing: Object.assign({ batch: true }, o) });
const val = (m, r, f) => m.rowAt(r).row[f];

test('a batch edit shows at once, marks the cell dirty and sends nothing', async () => {
  const sent = [], m = make({ writeBack: async (tx) => { sent.push(tx); return { status: 'applied' }; } });
  await m.editing.commit([{ r: 0, c: 1, value: 5 }]);
  assert.equal(val(m, 0, 'qty'), 5);
  assert.equal(m.editing.markOf('a', 'qty'), 'dirty');
  assert.equal(sent.length, 0);
  assert.deepEqual(m.editing.batchEdits().map((e) => [e.rowId, e.field, e.old, e.value]), [['a', 'qty', 1, 5]]);
  assert.deepEqual(m.editing.dirtyRows(), ['a']);
});

test('several edits of one cell are one change from the first old value; putting it back clears the mark', async () => {
  const m = make();
  await m.editing.commit([{ r: 0, c: 1, value: 5 }]);
  await m.editing.commit([{ r: 0, c: 1, value: 9 }]);
  assert.deepEqual(m.editing.batchEdits().map((e) => [e.old, e.value]), [[1, 9]]);
  await m.editing.commit([{ r: 0, c: 1, value: 1 }]);
  assert.equal(m.editing.batchEdits().length, 0);
  assert.equal(m.editing.markOf('a', 'qty'), null);
});

test('commitBatch sends one transaction (source batch), all rows or the rows named, and clears the marks', async () => {
  const sent = [], m = make({ writeBack: async (tx) => { sent.push(tx); return { status: 'applied' }; } });
  await m.editing.commit([{ r: 0, c: 1, value: 5 }, { r: 1, c: 2, value: 'FX2' }]);
  const tx = await m.editing.commitBatch(['b']);
  assert.equal(tx.source, 'batch');
  assert.deepEqual(sent[0].edits.map((e) => e.rowId), ['b']);
  assert.equal(m.editing.markOf('b', 'desk'), 'edited');
  assert.equal(m.editing.markOf('a', 'qty'), 'dirty');                 // the other row is still unsaved
  await m.editing.commitBatch();
  assert.equal(sent.length, 2);
  assert.deepEqual(m.editing.dirtyRows(), []);
});

test('the rules are checked before anything is sent; the problems name the cell', async () => {
  const sent = [], m = make({ writeBack: async (tx) => { sent.push(tx); return { status: 'applied' }; } });
  await m.editing.commit([{ r: 0, c: 1, value: 5 }]);
  m.rowModel.events && 0;
  m.live.apply({ update: [{ id: 'a', qty: -3, desk: 'FX' }] });          // the row changed under the batch to something the column refuses
  const ps = m.editing.batchProblems();
  assert.equal(ps.length, 1);
  assert.match(ps[0].message, /at least 0/);
  await assert.rejects(() => m.editing.commitBatch(), (e) => e.problems.length === 1);
  assert.equal(sent.length, 0);
});

test('discard puts the old values back, for all or for the named rows', async () => {
  const m = make();
  await m.editing.commit([{ r: 0, c: 1, value: 5 }, { r: 1, c: 1, value: 7 }]);
  assert.equal(m.editing.discardBatch(['a']), 1);
  assert.equal(val(m, 0, 'qty'), 1);
  assert.equal(val(m, 1, 'qty'), 7);
  assert.equal(m.editing.discardBatch(), 1);
  assert.equal(val(m, 1, 'qty'), 2);
  assert.equal(m.editing.markOf('b', 'qty'), null);
  assert.equal(m.editing.history().undo, 0);
});

test('a refusal by the server puts the old values back; undo works inside a batch', async () => {
  const m = make({ writeBack: async () => ({ status: 'refused', message: 'No' }) });
  await m.editing.commit([{ r: 0, c: 1, value: 5 }]);
  await m.editing.undo();
  assert.equal(val(m, 0, 'qty'), 1);
  assert.equal(m.editing.batchEdits().length, 0);
  await m.editing.commit([{ r: 0, c: 1, value: 6 }]);
  await assert.rejects(() => m.editing.commitBatch(), /No/);
  assert.equal(val(m, 0, 'qty'), 1);
});

test('without the option an edit is applied at once as before', async () => {
  const m = make({ batch: false });
  await m.editing.commit([{ r: 0, c: 1, value: 5 }]);
  assert.equal(m.editing.markOf('a', 'qty'), 'edited');
  assert.equal(m.editing.batchEdits().length, 0);
});
