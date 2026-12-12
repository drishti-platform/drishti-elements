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
/* The row-model contract (drishti_row-model.js): the registry (names, a pick by options, a pick by name, refusals, a model that registers itself),
   and the conformance kit run over the client model and the server model. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../elements/drishti-grid-model/src/drishti_index.js';
import { runKit, ROWS, COLS } from './row-model-kit.mjs';

const cols = () => new G.ColumnModel(COLS);

test('the client and the server model are registered; a datasource picks the server model, nothing the client', () => {
  assert.deepEqual(G.rowModelNames().filter((n) => n === 'server' || n === 'client'), ['server', 'client']);       // (the window and paged models register with the live set's library)
  assert.ok(G.rowModelFor({ rows: [] }, cols()) instanceof G.ClientRowModel);
  assert.ok(G.rowModelFor({ datasource: G.memoryDatasource([]) }, cols()) instanceof G.ServerRowModel);
});
test('the option rowModel names a model, and an unknown name is refused with the names there are', () => {
  assert.ok(G.rowModelFor({ rowModel: 'client', rows: [], datasource: G.memoryDatasource([]) }, cols()) instanceof G.ClientRowModel);
  assert.throws(() => G.rowModelFor({ rowModel: 'columnar' }, cols()), /no row model "columnar".*server.*client/);
});
test('a model registers itself by name and is picked by its match, highest priority first; it can be removed', () => {
  const made = [];
  G.registerRowModel('probe', { priority: 150, match: (o) => o.probe === true, create: (o, c) => { made.push(c); return { probe: true }; } });
  try {
    assert.equal(G.rowModelNames()[0], 'probe');
    assert.deepEqual(G.rowModelFor({ probe: true }, 'cols'), { probe: true });
    assert.equal(made[0], 'cols');
    assert.ok(G.rowModelFor({ rows: [] }, cols()) instanceof G.ClientRowModel);
  } finally { assert.equal(G.unregisterRowModel('probe'), true); }
  assert.equal(G.unregisterRowModel('probe'), false);
});
test('a model with no create is refused, and a grid with no model registered says which part to load', () => {
  assert.throws(() => G.registerRowModel('bad', {}), /create/);
  const keep = ['client', 'server'].map((n) => n);
  G.unregisterRowModel('client'); G.unregisterRowModel('server');
  try { assert.throws(() => G.rowModelFor({ rows: [] }, cols()), /no registered row model fits.*load a row model part/); }
  finally {
    G.registerRowModel('client', { priority: 0, match: () => true, create: (o, c) => new G.ClientRowModel({ columns: c, rows: o.rows || [] }) });
    G.registerRowModel('server', { priority: 10, match: (o) => !!o.datasource, create: (o) => new G.ServerRowModel({ datasource: o.datasource }) });
  }
  assert.equal(keep.length, 2);
});
test('rowModelProblems names what a model lacks', () => {
  assert.deepEqual(G.rowModelProblems(null), ['not an object']);
  const p = G.rowModelProblems({ rowCount() {} });
  assert.ok(p.includes('no method rowAt') && p.includes('no events bus') && p.includes('no capabilities'));
  assert.deepEqual(G.rowModelProblems(new G.ClientRowModel({ columns: cols(), rows: [] })), []);
});

runKit('client model', (rows, columns) => G.rowModelFor({ rowModel: 'client', rows: rows, getRowId: (r) => r.id }, columns));
runKit('server model (memory datasource, small blocks)', (rows, columns) => G.rowModelFor({ datasource: G.memoryDatasource(rows, { columns: columns }), blockSize: 10, getRowId: (r) => r.id }, columns));
