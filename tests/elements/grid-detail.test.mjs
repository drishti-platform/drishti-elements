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
/* Grid parity E28 (the part that needs no page): which options make a grid a master-detail grid, the height a panel starts with and keeps, and the keys.
   The panels, a nested grid, a lazy load and the automatic height are drawn by the browser test. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../elements/drishti-grid-model/src/drishti_index.js';
import * as D from '../../elements/drishti-grid-detail/src/drishti_index.js';

const COLS = [{ field: 'id' }, { field: 'name' }];
const rows = [{ id: 'a', name: 'A', children: [{ k: 1 }] }, { id: 'b', name: 'B', children: [] }];
const model = (detail) => G.createGridModel({ columns: COLS, rows: rows, getRowId: (r) => r.id, detail: detail });

test('a grid has master-detail rows with render, load or grid', () => {
  assert.equal(model(undefined).detailEnabled(), false);
  assert.equal(model({ render: () => 'x' }).detailEnabled(), true);
  assert.equal(model({ load: () => Promise.resolve('x') }).detailEnabled(), true);
  assert.equal(model({ grid: { columns: [{ field: 'k' }] } }).detailEnabled(), true);
  assert.equal(model({ height: 200 }).detailEnabled(), false, 'a height alone is no content');
});

test('a panel starts at its height, or 120 px for auto, and keeps the height it has measured', () => {
  assert.equal(D.detailHeight({ render: () => '' }, null), 160);
  assert.equal(D.detailHeight({ height: 220 }, null), 220);
  assert.equal(D.detailHeight({ height: 'auto' }, null), 120);
  assert.equal(D.detailHeight({ height: 'auto' }, { height: 333 }), 333);
});

test('Alt+Down and Alt+Up are the detail keys of a grid that has detail rows only', () => {
  const g = model({ grid: { field: 'children', columns: [{ field: 'k' }] } });
  g.viewport.resize(600, 300);
  g.key({ key: 'ArrowDown' });
  assert.equal(g.key({ key: 'ArrowDown', altKey: true }).action, 'detail-open');
  assert.equal(g.key({ key: 'ArrowUp', altKey: true }).action, 'detail-close');
  const plain = model(undefined);
  plain.viewport.resize(600, 300);
  plain.key({ key: 'ArrowDown' });
  assert.notEqual(plain.key({ key: 'ArrowDown', altKey: true }).action, 'detail-open');
});

test('the part registers itself where the grid asks for it', async () => {
  const k = await import('../../elements/drishti-kernel/src/drishti_index.js');
  assert.equal(typeof k.provided('grid.detail', 'detail').detailPanel, 'function');
});
