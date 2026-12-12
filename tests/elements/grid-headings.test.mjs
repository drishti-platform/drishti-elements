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
/* The heading drag's plan (grid parity E18), no page: where a heading may go, the pin it takes in a zone, the three locks and their words, the step
   along a pane, what a plan does to the column model, the group well's rules, and the sort badge's number. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../elements/drishti-grid-model/src/drishti_index.js';
import * as H from '../../elements/drishti-grid-headings/src/drishti_index.js';

const COLS = [{ field: 'id', lockPosition: true }, { field: 'desk', enableRowGroup: true }, { field: 'book' }, { field: 'qty', type: 'number' }, { field: 'mtm', type: 'number', pinned: 'right' }, { field: 'note', movable: false }];
const model = () => G.createGridModel({ columns: COLS, rows: [{ id: 'a', desk: 'X', book: 'b', qty: 1, mtm: 2, note: '' }], getRowId: (r) => r.id });
const ids = (m) => m.columns.all().map((c) => c.id);

test('a drop beside a heading gives the new order; nothing changes when it is where it was', () => {
  const m = model(), all = m.columns.all();
  const p = H.planMove(all, 'qty', { id: 'id', after: false }, null);
  assert.equal(p.ok, false, 'dropped before the locked first column, which would shift it');
  assert.match(p.why, /id stays where it is/);
  const q = H.planMove(all, 'qty', { id: 'book', after: false }, null);
  assert.ok(q.ok);
  assert.deepEqual(q.order, ['id', 'desk', 'qty', 'book', 'mtm', 'note']);
  assert.equal(H.planMove(all, 'book', { id: 'desk', after: true }, null).changed, false);
});

test('a pin zone pins at the edge: left goes to the front (behind a locked first column it is refused), right to the end', () => {
  const all = model().columns.all();
  const r = H.planMove(all, 'qty', null, 'right');
  assert.deepEqual([r.ok, r.pin, r.order[r.order.length - 1]], [true, 'right', 'qty']);
  const l = H.planMove(all, 'qty', null, 'left');
  assert.equal(l.ok, false);
  assert.match(l.why, /id stays where it is/);
  const u = H.planMove(all, 'mtm', { id: 'qty', after: true }, null);
  assert.deepEqual([u.ok, u.pin], [true, null]);
});

test('locks: movable false, lockPosition and lockPinned each refuse in words', () => {
  const all = model().columns.all();
  assert.equal(H.canPick(all[5]).why, 'note cannot be moved');
  assert.equal(H.canPick(all[0]).why, 'id stays where it is');
  assert.equal(H.canPick(all[1]).ok, true);
  const pinned = all.map((c) => (c.id === 'desk' ? Object.assign({}, c, { lockPinned: true }) : c));
  assert.equal(H.planMove(pinned, 'desk', null, 'left').why, 'desk stays unpinned');
  assert.equal(H.planMove(pinned, 'desk', { id: 'qty', after: true }, null).ok, true, 'a lock-pinned column still moves inside its pane');
  assert.equal(H.planMove(pinned.map((c) => (c.id === 'mtm' ? Object.assign({}, c, { lockPinned: true }) : c)), 'mtm', { id: 'qty', after: true }, null).why, 'mtm stays pinned right');
});

test('stepTarget: the neighbour in the same pane; the end of a pane gives nothing', () => {
  const m = model(), shown = m.columns.visible();
  assert.deepEqual(H.stepTarget(shown, 'book', -1), { id: 'desk', after: false });
  assert.deepEqual(H.stepTarget(shown, 'book', 1), { id: 'qty', after: true });
  assert.equal(H.stepTarget(shown, 'note', 1), null, 'note is the last of the centre; mtm is pinned right');
  assert.equal(H.stepTarget(shown, 'nope', 1), null);
});

test('applyPlan moves and pins through the column model; one change event per call', () => {
  const m = model();
  const seen = [];
  m.columns.events.on('changed', (e) => seen.push(e.what));
  assert.equal(H.planMove(m.columns.all(), 'qty', { id: 'id', after: false }, undefined).ok, false);
  const q = H.planMove(m.columns.all(), 'qty', null, 'right');
  H.applyPlan(m.columns, 'qty', q);
  assert.equal(m.columns.get('qty').pinned, 'right');
  assert.equal(ids(m).pop(), 'qty');
  assert.deepEqual(seen, ['pinned', 'order']);
});

test('the group well: only a groupable, unrestricted column outside a pivot, once', () => {
  const m = model();
  assert.equal(H.canGroup(m, 'desk').ok, true);
  assert.match(H.canGroup(m, 'qty').why, /qty cannot group rows/);
  m.setRowGroups(['desk']);
  assert.deepEqual(H.groupsOf(m), ['desk']);
  assert.match(H.canGroup(m, 'desk').why, /already grouped by desk/);
  const r = G.createGridModel({ columns: [{ field: 'id' }, { field: 'sec', restricted: true, enableRowGroup: true }], rows: [{ id: 'a', sec: 1 }], getRowId: (x) => x.id });
  assert.match(H.canGroup(r, 'sec').why, /restricted for you/);
  assert.equal(H.canGroup(m, 'zzz').ok, false);
});

test('the sort badge numbers a sort of several columns, none for one', () => {
  assert.equal(H.sortRank([{ colId: 'a', sort: 'asc' }], 'a'), null);
  const s = [{ colId: 'a', sort: 'asc' }, { colId: 'b', sort: 'desc' }];
  assert.deepEqual([H.sortRank(s, 'a'), H.sortRank(s, 'b'), H.sortRank(s, 'c')], [1, 2, null]);
});
