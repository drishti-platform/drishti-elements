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
/* Grid parity E29: tree data II on the client model. Rows that name their parent (no path), the label of a node, a filter that keeps what is below a hit,
   and figures that roll up the rows of a node and everything below it. (Lazy children are the server model's: isServerSideGroup.) */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../elements/drishti-grid-model/src/drishti_index.js';

const rows = () => [
  { id: 'bank', parent: null, name: 'Bank', qty: 1 },
  { id: 'rates', parent: 'bank', name: 'Rates', qty: 2 },
  { id: 'irs1', parent: 'rates', name: 'IRS-1', qty: 10 },
  { id: 'irs2', parent: 'rates', name: 'IRS-2', qty: 20 },
  { id: 'fx', parent: 'bank', name: 'FX', qty: 4 },
  { id: 'fwd', parent: 'fx', name: 'Fwd', qty: 40 },
  { id: 'orphan', parent: 'gone', name: 'Orphan', qty: 7 }
];
const mk = (o) => G.createGridModel(Object.assign({ columns: [{ field: 'name' }, { field: 'qty', type: 'number', aggFunc: 'sum' }], rows: rows(), getRowId: (r) => r.id, treeData: true,
  parentIdField: 'parent', treeLabelField: 'name', groupDefaultExpanded: -1 }, o || {}));
const names = (g) => { const o = []; for (let i = 0; i < g.rowCount(); i++) { const r = g.rowAt(i); o.push('-'.repeat(r.depth) + (r.treeKey || '?')); } return o; };

test('rows that name their parent make the tree (a missing parent: a top row), labelled by a field', () => {
  assert.deepEqual(names(mk()), ['Bank', '-Rates', '--IRS-1', '--IRS-2', '-FX', '--Fwd', 'Orphan']);
  const byFn = mk({ parentIdField: undefined, getParentId: (r) => r.parent, treeLabelField: undefined, getTreeLabel: (r) => r.name.toUpperCase() });
  assert.equal(names(byFn)[1], '-RATES');
  assert.equal(names(mk({ treeLabelField: undefined }))[1], '-rates');                          // no label: the id
});

test('a cycle is refused in words; two rows of one id too', () => {
  const bad = rows(); bad[0].parent = 'irs1';
  assert.throws(() => mk({ rows: bad }), /own ancestor/);
  const dup = rows(); dup.push({ id: 'fx', parent: null, name: 'again', qty: 1 });
  assert.throws(() => mk({ rows: dup }), /two rows have the id fx/);
});

test('the filter keeps the nodes above a hit; the mode descendants keeps what is below it', () => {
  const f = { name: { type: 'text', op: 'equals', value: 'rates' } };
  const a = mk(); a.setFilterModel(f);
  assert.deepEqual(names(a), ['Bank', '-Rates']);
  const d = mk({ treeFilterMode: 'descendants' }); d.setFilterModel(f);
  assert.deepEqual(names(d), ['Bank', '-Rates', '--IRS-1', '--IRS-2']);
  d.setFilterModel({ name: { type: 'text', op: 'equals', value: 'irs-2' } });
  assert.deepEqual(names(d), ['Bank', '-Rates', '--IRS-2']);                                    // a leaf has nothing below it
});

test('rollup: a node with a row shows its own row and everything below it', () => {
  const plain = mk();
  assert.equal(plain.rowAt(1).aggregates, null);                                                 // as before: the node's own row
  const roll = mk({ treeRollup: true });
  const q = (i) => roll.rowAt(i).aggregates.qty;
  assert.equal(roll.cellValue(1, 1), 32);                                                        // the cell shows the rolled-up figure, not the row's own 2
  assert.equal(plain.cellValue(1, 1), 2);
  assert.deepEqual([q(0), q(1), q(4)], [77, 32, 44]);                                            // bank 1 + 2 + 10 + 20 + 4 + 40
});
