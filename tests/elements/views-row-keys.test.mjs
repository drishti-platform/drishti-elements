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
/* Row keys in the page (contract 1.13): a panel that names a row key, or offers a drag, reorder, reparent, move or drop, draws each row
   with data-dv-key, so the drag layer and a selection sent as records (each:) read the key the server knows. A panel of an older view
   draws its rows as before. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { fakePage } from './drishti_fake-dom.mjs';
import { rowKeyField, keysInPage, kindOf } from '../../elements/drishti-views-core/src/drishti_index.js';
import '../../elements/drishti-views-kinds/src/drishti_index.js';
import { MAKERS } from '../../elements/drishti-views-makers/src/drishti_makers.js';

test('row keys: the field a panel names, and whether its rows carry their keys', () => {
  assert.equal(rowKeyField({ rowKey: 'LIMIT_ID' }), 'LIMIT_ID');
  assert.equal(rowKeyField({ data: { rowKey: 'ID' } }), 'ID');
  assert.equal(rowKeyField({ key: 'F2' }), '');                                   // a panel's own key is a function key
  assert.equal(keysInPage({ id: 'g', kind: 'grid' }), false);
  assert.equal(keysInPage({ id: 'g', kind: 'grid', rowKey: 'ID' }), true);
  ['reorder', 'reparent'].forEach((k) => assert.equal(keysInPage({ [k]: true }), true));
  assert.equal(keysInPage({ drag: { as: 'trade' } }), true);
  assert.equal(keysInPage({ drop: { accepts: ['trade'] } }), true);
  assert.equal(keysInPage({ on: { move: [] } }), true);
});

function grid(panel) {
  const made = [];
  class Grid { constructor(box, o) { made.push(o); this.model = { setRowGroups() {}, setSortModel() {} }; } refresh() {} on() {} destroy() {} }
  const ds = { name: 't', key: ['id'], held: [], fields: [{ name: 'id' }], field: () => null, def: {}, source: () => Promise.resolve([{ id: 'A', LIMIT_ID: 'L-7' }]) };
  const ctx = { density: 'compact', library: () => Promise.resolve({}), setSelection() {}, readOnly: () => false };
  return MAKERS.grid.make({ Grid }, {}, Object.assign({ id: 'g', kind: 'grid', data: { dataset: 't', rowModel: 'client' } }, panel), ds, ctx).then(() => made[0]);
}

test('row keys: a grid of an older view keeps its ids and writes no key', async () => {
  const o = await grid({});
  assert.equal(o.getRowData, undefined);
  assert.equal(o.getRowId({ id: 'A' }, 0), 'A');
});

test('row keys: a grid that names its row key selects and marks rows by it; one that reorders marks them by the dataset key', async () => {
  const o = await grid({ rowKey: 'LIMIT_ID' });
  assert.equal(o.getRowId({ id: 'A', LIMIT_ID: 'L-7' }, 0), 'L-7');
  assert.deepEqual(o.getRowData({ id: 'A', LIMIT_ID: 'L-7' }), { dvKey: 'L-7' });
  const r = await grid({ reorder: true });
  assert.equal(r.getRowId({ id: 'A' }, 0), 'A');
  assert.deepEqual(r.getRowData({ id: 'A' }), { dvKey: 'A' });
});

test('row keys: a tree that reparents marks each node row by its node; one that does not, nothing', async () => {
  const made = [];
  class Tree { constructor(box, o) { made.push(o); } destroy() {} }
  const ds = { held: null, rows: () => Promise.resolve([{ node: 'NS-1', parent: '' }]), field: () => null };
  const ctx = { density: 'compact' };
  await MAKERS.tree.make({ Tree }, {}, { id: 't', kind: 'tree', reparent: true, data: { dataset: 'n', node: 'node', parent: 'parent' } }, ds, ctx);
  await MAKERS.tree.make({ Tree }, {}, { id: 't2', kind: 'tree', data: { dataset: 'n', node: 'node' } }, ds, ctx);
  assert.deepEqual(made[0].hooks.rowData({ __id: 'NS-1' }), { dvKey: 'NS-1' });
  assert.equal(made[1].hooks, undefined);
});

function table(panel, kind) {
  const p = fakePage(), body = p.host();
  const ctx = { doc: p.doc, messages: {}, tools: {}, emit() {}, place: null, readOnly: () => false, part: () => Promise.reject(new Error('no part')) };
  kindOf(kind || 'table').paint(body, Object.assign({ id: 'q', kind: kind || 'table' }, panel), ctx);
  return body.querySelectorAll('tr').filter((r) => r.parentNode && r.parentNode.tagName === 'TBODY');
}

test('row keys: a table or ladder that reorders writes each row\'s key (its key, else its path); an older one writes none', () => {
  const data = { columns: ['Item'], rows: [{ cells: [{ text: 'Margin call' }], key: 'Q-1', path: 'p1', highlight: false }, { cells: [{ text: 'Break' }], path: 'p2', highlight: false }] };
  assert.deepEqual(table({ reorder: true, data }).map((r) => r.dataset.dvKey), ['Q-1', 'p2']);
  assert.deepEqual(table({ reorder: true, data }, 'ladder').map((r) => r.dataset.dvKey), ['Q-1', 'p2']);
  assert.deepEqual(table({ data }).map((r) => r.dataset.dvKey), [undefined, undefined]);
});
