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
/* A grid panel's rowModel (contract 1.6 Grid.rowModel) reaches the grid: `client` paints a client grid, `columnar` and `auto` are passed as
   named, no word leaves the grid's default (the columnar model, loaded by the maker), and a server source keeps its own model. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { DATA_MAKERS } from '../../elements/drishti-views-makers/src/drishti_makers-data.js';

function run(rowModel, src) {
  const made = [], loaded = [];
  class Grid { constructor(box, o) { made.push(o); this.model = { setRowGroups() {}, setSortModel() {} }; } refresh() {} on() {} destroy() {} }
  const ds = { name: 't', key: ['id'], held: [], fields: [{ name: 'id' }], field: () => null, def: {}, source: () => Promise.resolve(src || [{ id: 'A' }]) };
  const ctx = { density: 'compact', library: (n) => { loaded.push(n); return Promise.resolve({}); }, setSelection() {}, readOnly: () => false };
  const panel = { id: 'g', kind: 'grid', data: Object.assign({ dataset: 't' }, rowModel === undefined ? {} : { rowModel }) };
  return DATA_MAKERS.grid.make({ Grid }, {}, panel, ds, ctx).then(() => ({ o: made[0], loaded }));
}

test('rowModel: client reaches the grid as client, and the columnar library is not asked for', async () => {
  const r = await run('client');
  assert.equal(r.o.rowModel, 'client'); assert.deepEqual(r.loaded, []);
});

test('no rowModel: the grid takes its default, which is columnar because the maker loads that model', async () => {
  const r = await run(undefined);
  assert.equal(r.o.rowModel, undefined); assert.deepEqual(r.loaded, ['drishti-grid-columnar']);
});

test('columnar and auto are passed as named; an unknown word and a server source leave the default', async () => {
  assert.equal((await run('columnar')).o.rowModel, 'columnar');
  assert.equal((await run('auto')).o.rowModel, 'auto');
  assert.equal((await run('bogus')).o.rowModel, undefined);
  const server = await run('client', { getRows() {} });
  assert.equal(server.o.rowModel, undefined); assert.ok(server.o.datasource);
});
