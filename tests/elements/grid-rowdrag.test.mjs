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
/* The row drag's plans (grid parity E33), no page: rows moved before or after another, a tree's re-parent with its cycle check, where a pointer is on a row. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../../elements/drishti-grid-chrome/src/drishti_index.js';

test('planRowMove: moved rows keep their order and land beside the target; no change gives null', () => {
  const o = ['a', 'b', 'c', 'd', 'e'];
  assert.deepEqual(C.planRowMove(o, ['d'], 'b', 'before'), ['a', 'd', 'b', 'c', 'e']);
  assert.deepEqual(C.planRowMove(o, ['a'], 'c', 'after'), ['b', 'c', 'a', 'd', 'e']);
  assert.deepEqual(C.planRowMove(o, ['e', 'b'], 'c', 'after'), ['a', 'c', 'b', 'e', 'd'], 'several rows keep the order they had');
  assert.equal(C.planRowMove(o, ['b'], 'c', 'before'), null, 'already there');
  assert.equal(C.planRowMove(o, ['b'], 'b', 'before'), null, 'onto itself');
  assert.equal(C.planRowMove(o, ['b', 'c'], 'c', 'after'), null, 'the target is moving');
  assert.equal(C.planRowMove(o, ['zz'], 'c', 'after'), null);
  assert.equal(C.planRowMove(o, [], 'c', 'after'), null);
});

const TREE = [{ id: 'r', p: null }, { id: 'a', p: 'r' }, { id: 'b', p: 'a' }, { id: 'c', p: 'r' }, { id: 'd', p: null }];
const idOf = (x) => x.id;

test('withDescendants walks down the tree and stops at cycles', () => {
  assert.deepEqual(Array.from(C.withDescendants(TREE, idOf, (x) => x.p, ['a'])).sort(), ['a', 'b']);
  assert.deepEqual(Array.from(C.withDescendants(TREE, idOf, (x) => x.p, ['r'])).sort(), ['a', 'b', 'c', 'r']);
  const loop = [{ id: 'x', p: 'y' }, { id: 'y', p: 'x' }];
  assert.deepEqual(Array.from(C.withDescendants(loop, idOf, (x) => x.p, ['x'])).sort(), ['x', 'y']);
});

test('planReparent: moved rows become children; never of themselves or their own children; the rest are the same objects', () => {
  const r = C.planReparent(TREE, idOf, 'p', ['c'], 'a');
  assert.equal(r.ok, true);
  assert.equal(r.changed, 1);
  assert.equal(r.rows.find((x) => x.id === 'c').p, 'a');
  assert.equal(r.rows[0], TREE[0], 'untouched rows are not copied');
  assert.equal(TREE[3].p, 'r', 'the input is not changed');
  const cyc = C.planReparent(TREE, idOf, 'p', ['r'], 'b');
  assert.equal(cyc.ok, false);
  assert.match(cyc.why, /own child/);
  assert.equal(C.planReparent(TREE, idOf, 'p', ['a'], 'a').ok, false);
  const top = C.planReparent(TREE, idOf, 'p', ['b'], null);
  assert.deepEqual([top.ok, top.rows.find((x) => x.id === 'b').p], [true, null]);
  assert.equal(C.planReparent(TREE, idOf, 'p', ['a'], 'r').changed, 0, 'already its parent');
});

test('dropWhere: the middle of a tree row is into, else the nearer half', () => {
  assert.equal(C.dropWhere(2, 28, true), 'before');
  assert.equal(C.dropWhere(14, 28, true), 'into');
  assert.equal(C.dropWhere(26, 28, true), 'after');
  assert.equal(C.dropWhere(14, 28, false), 'after');
  assert.equal(C.dropWhere(5, 28, false), 'before');
});
