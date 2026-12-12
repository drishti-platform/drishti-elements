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
/* Grid parity E09 (the slice): sticky group rows. stickyChain gives the group rows above a row, outermost first, from the grid's own rows; nothing is
   summed by it (a group's figure is the one the row model holds). */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../elements/drishti-grid-model/src/drishti_index.js';
import * as K from '../../elements/drishti-kernel/src/drishti_index.js';
import * as P from '../../elements/drishti-grid-groups/src/drishti_index.js';

const rows = [];
['A', 'B'].forEach((d) => ['x', 'y'].forEach((b) => { for (let t = 1; t <= 3; t++) { rows.push({ id: d + b + t, desk: d, book: d + b, qty: t }); } }));
const cols = () => new G.ColumnModel([{ field: 'id' }, { field: 'desk' }, { field: 'book' }, { field: 'qty', type: 'number', aggFunc: 'sum' }]);
const model = () => { const m = G.rowModelFor({ rows: rows, getRowId: (r) => r.id }, cols()); m.setGroupBy(['desk', 'book']); m.expandToLevel(2); return m; };

test('the part registers itself under grid.band', () => {
  assert.equal(K.provided('grid.band', 'groups').stickyChain, P.stickyChain);
});

test('a leaf below two levels has both group rows above it, outermost first', () => {
  const m = model();
  const kinds = []; for (let i = 0; i < m.rowCount(); i++) { const x = m.rowAt(i); kinds.push(x.kind[0] + x.depth); }
  assert.equal(kinds.slice(0, 5).join(','), 'g0,g1,l2,l2,l2');
  assert.deepEqual(P.stickyChain(m, 3), [0, 1]);
  assert.deepEqual(P.stickyChain(m, 4), [0, 1]);
});

test('a group row has only the levels above it; a top-level group and a missing row have none', () => {
  const m = model();
  assert.deepEqual(P.stickyChain(m, 5), [0], 'the second book (level 1): its desk');
  assert.deepEqual(P.stickyChain(m, 0), []);
  assert.deepEqual(P.stickyChain(m, -1), []);
  assert.deepEqual(P.stickyChain(m, 9999), []);
});

test('the chain follows the open state: a closed first book leaves the desk and the next book', () => {
  const m = model();
  m.setExpanded(['A', 'Ax'], false);
  assert.equal(m.rowAt(2).kind, 'group');
  assert.deepEqual(P.stickyChain(m, 3), [0, 2]);
});

test('the chain reads rows only: the figures are the model\'s, none is made here', () => {
  const m = model();
  const seen = []; const rowAt = m.rowAt.bind(m);
  const spy = { rowAt: (i) => { seen.push(i); return rowAt(i); } };
  P.stickyChain(spy, 4);
  assert.ok(seen.every((i) => i <= 4));
  assert.equal(m.rowAt(1).aggregates.qty, 6, 'the group figure is the row model\'s');
});

test('the look-back is bounded', () => {
  const big = { rowAt: () => ({ kind: 'leaf', depth: 1 }) };
  assert.deepEqual(P.stickyChain(big, 50000, 100), []);
});

test('group footers (E09): one footer after each open group, with the group\'s own figures', () => {
  const m = G.rowModelFor({ rows: rows, getRowId: (r) => r.id, groupFooters: true }, cols()); m.setGroupBy(['desk', 'book']); m.expandToLevel(2);
  const kinds = []; for (let i = 0; i < m.rowCount(); i++) { const x = m.rowAt(i); kinds.push(x.kind[0] + x.depth); }
  assert.equal(kinds.slice(0, 6).join(','), 'g0,g1,l2,l2,l2,f2');
  assert.equal(kinds.filter((k) => k[0] === 'f').length, 6, 'two desks and four books');
  const foot = m.rowAt(5);
  assert.equal(foot.kind, 'footer'); assert.equal(foot.aggregates.qty, 6); assert.equal(foot.aggregates, m.rowAt(1).aggregates, 'the same figures, not summed again');
  assert.equal(m.indexOfId('Ax1'), 2);
  m.setExpanded(['A', 'Ax'], false);
  assert.equal(m.rowAt(1).kind, 'group'); assert.equal(m.rowAt(2).kind, 'group', 'a closed book has no footer');
  m.setGroupFooters(false);
  assert.ok(!Array.from({ length: m.rowCount() }, (_, i) => m.rowAt(i).kind).includes('footer'));
});

test('no option: no footer', () => {
  const m = model();
  for (let i = 0; i < m.rowCount(); i++) { assert.notEqual(m.rowAt(i).kind, 'footer'); }
});

test('state II (E21): the groups and which are open, the selection and the ranges are kept and given back', async () => {
  const mk = () => new G.GridModel({ columns: [{ field: 'id' }, { field: 'desk' }, { field: 'book' }, { field: 'qty', type: 'number', aggFunc: 'sum' }], rows: rows, getRowId: (r) => r.id, rowModel: 'client' });
  const a = mk(); a.setRowGroups(['desk', 'book']); a.rowModel.expandToLevel(1); a.rowModel.setExpanded(['A', 'Ax'], true);
  a.selection.selectAll(['Ax1']); a.selection.startRange(1, 1);
  const st = JSON.parse(JSON.stringify(a.getState()));
  assert.equal(st.version, 2); assert.deepEqual(st.groupBy, ['desk', 'book']); assert.deepEqual(st.selected, ['Ax1']); assert.equal(st.ranges.length, 1);
  const b = mk(); await b.setState(st);
  assert.deepEqual(b.rowModel.groupBy, ['desk', 'book']);
  assert.equal(b.rowCount(), a.rowCount()); assert.equal(b.rowAt(2).id, a.rowAt(2).id);
  assert.deepEqual(b.selection.selectedIds(), ['Ax1']); assert.equal(b.selection.ranges.length, 1);
  const old = mk(); await old.setState({ columns: a.columns.getState() });                // a state with no version: read as it was
  assert.equal(old.rowModel.groupBy.length, 0);
});
