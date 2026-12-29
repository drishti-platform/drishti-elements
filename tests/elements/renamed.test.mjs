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
/* The earlier spellings of grid options, methods and events (5.0.0; drishti_renamed.js): for every row of the table, the earlier spelling
   and the new one give the same grid, the earlier one is said once through the kernel's deprecated(), and a state saved before 5.0.0 reads
   the same. This file and the table are the only places the earlier spellings are written. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../elements/drishti-grid-model/src/drishti_index.js';
import { deprecations, resetDeprecations } from '../../elements/drishti-kernel/src/drishti_index.js';
import { ColumnarRowModel } from '../../elements/drishti-grid-columnar/src/drishti_index.js';

const ROWS = () => [{ id: 'a', desk: 'FX', mtm: 5, tag: 'x' }, { id: 'b', desk: 'IR', mtm: -3, tag: 'y' }, { id: 'c', desk: 'FX', mtm: 20, tag: 'y' }];
const silent = (fn) => { const w = console.warn; const said = []; console.warn = (m) => said.push(m); try { return [fn(), said]; } finally { console.warn = w; } };
const columnsOf = (m) => m.columns.all().map((c) => { const o = {}; G.RENAMED.filter((r) => r.kind === 'column').forEach((r) => { o[r.new] = c[r.new]; }); return o; });

test('the table: 22 options, methods and events and one request key, each with an old and a new name, a kind and the removal version', () => {
  const named = G.RENAMED.filter((r) => r.kind !== 'request');
  assert.equal(named.length, 22);
  assert.equal(new Set(named.map((r) => r.old)).size, 22);
  assert.deepEqual(G.RENAMED.filter((r) => r.kind === 'request').map((r) => [r.old, r.new]), [['aggFunc', 'agg']]);
  G.RENAMED.forEach((r) => { assert.ok(r.old && r.new && r.old !== r.new); assert.ok(['column', 'grid', 'view', 'method', 'event', 'request'].includes(r.kind)); assert.equal(r.removed, '6.0.0'); });
});

const COLUMN_VALUES = { aggFunc: 'max', enableRowGroup: false, enablePivot: true, enableValue: true, columnGroupShow: 'closed', lockPosition: true, lockPinned: true,
  cellClassRules: { big: { op: 'gt', value: 10 } } };

for (const r of G.RENAMED.filter((x) => x.kind === 'column')) {
  test('column ' + r.old + ' and ' + r.new + ' make the same column, and the earlier one is said once', () => {
    resetDeprecations();
    const value = COLUMN_VALUES[r.old];
    const now = r.convert === 'rules' ? G.rulesFromMap(value) : value;
    const make = (k, v) => G.createGridModel({ columns: [{ field: 'desk', group: 'G' }, Object.assign({ field: 'mtm', type: 'number', group: 'G' }, { [k]: v })], rows: ROWS(), getRowId: (x) => x.id });
    const [a, said] = silent(() => [make(r.old, value), make(r.old, value)]);
    const b = make(r.new, now);
    assert.deepEqual(columnsOf(a[0]), columnsOf(b));
    assert.equal(a[0].columns.get('mtm')[r.old], undefined);
    assert.deepEqual(deprecations().map((d) => d.name), [r.old]);
    assert.equal(said.length, 1);
    assert.match(said[0], new RegExp(r.old + '.*' + r.new + '.*6\\.0\\.0'));
  });
}

const OPTION_VALUES = { rowClassRules: { loss: { field: 'mtm', op: 'lt', value: 0 } }, getDataPath: (x) => [x.desk, x.id], isServerSideGroup: () => false,
  getServerSideGroupKey: (x) => x.id, groupDefaultExpanded: -1, alignedGrids: [], sideBar: { panes: ['columns'], open: 'columns' }, statusPanels: ['rows'],
  floatingFilters: true, grandTotalRow: 'bottom' };

for (const r of G.RENAMED.filter((x) => x.kind === 'grid' || x.kind === 'view')) {
  test('option ' + r.old + ' and ' + r.new + ' give the same options, and the earlier one is said once', () => {
    resetDeprecations();
    const value = OPTION_VALUES[r.old];
    const now = r.convert === 'rules' ? G.rulesFromMap(value) : value;
    const [m, said] = silent(() => G.createGridModel({ columns: [{ field: 'desk' }, { field: 'mtm', type: 'number' }], rows: ROWS(), getRowId: (x) => x.id, [r.old]: value }));
    assert.deepEqual(m.o[r.new], now);
    assert.equal(r.old in m.o, false);
    assert.equal(said.length, 1);
    const both = silent(() => G.renamedOptions({ [r.old]: value, [r.new]: 'kept' }))[0];
    assert.equal(both[r.new], 'kept');                                  // both written: the new one wins
  });
}

test('the rules converter: a class map becomes the list written by hand, and the list classes the same rows', () => {
  const map = { big: { op: 'gt', value: 10 }, flagged: { field: 'tag', op: 'eq', value: 'x' } };
  const list = [{ when: { op: 'gt', value: 10 }, class: 'big' }, { when: { field: 'tag', op: 'eq', value: 'x' }, class: 'flagged' }];
  assert.deepEqual(G.rulesFromMap(map), list);
  ROWS().forEach((row) => assert.equal(G.classesFor(list, row.mtm, row, 0, true), G.classesFor(map, row.mtm, row, 0, true)));
});

test('methods applyTransaction and applyTransactionAsync call applyChanges and queueChanges, each said once', async () => {
  resetDeprecations();
  const a = G.createGridModel({ columns: [{ field: 'desk' }, { field: 'mtm', type: 'number' }], rows: ROWS(), getRowId: (x) => x.id });
  const b = G.createGridModel({ columns: [{ field: 'desk' }, { field: 'mtm', type: 'number' }], rows: ROWS(), getRowId: (x) => x.id });
  const tx = () => ({ update: [{ id: 'a', desk: 'FX', mtm: 99, tag: 'x' }], add: [{ id: 'd', desk: 'EQ', mtm: 1, tag: 'z' }], remove: ['b'] });
  const [ra, said] = silent(() => [a.applyTransaction(tx()), a.applyTransaction(tx())][0]);
  const rb = b.applyChanges(tx());
  assert.deepEqual({ added: ra.added, updated: ra.updated, removed: ra.removed }, { added: rb.added, updated: rb.updated, removed: rb.removed });
  assert.equal(said.length, 1);
  const [p] = silent(() => a.applyTransactionAsync({ update: [{ id: 'c', desk: 'FX', mtm: 7, tag: 'y' }] }));
  await Promise.all([p, b.queueChanges({ update: [{ id: 'c', desk: 'FX', mtm: 7, tag: 'y' }] })]);
  assert.equal(a.rowModel.getRowById('c').mtm, b.rowModel.getRowById('c').mtm);
  assert.deepEqual(deprecations().map((d) => d.name), ['applyTransaction', 'applyTransactionAsync']);
});

test('events: a subscription under an earlier name hears the new event (said once); the DOM event is sent under both names', () => {
  resetDeprecations();
  const m = G.createGridModel({ columns: [{ field: 'desk' }, { field: 'mtm', type: 'number' }], rows: ROWS(), getRowId: (x) => x.id });
  const heard = [], sent = [];
  m.setEventTarget({ dispatchEvent: (e) => { sent.push(e.type); return true; } });
  const [, said] = silent(() => { m.on('rowDataUpdated', () => heard.push('old')); m.events.on('rowDataUpdated', () => heard.push('old-bus')); });
  m.on('rowsChanged', () => heard.push('new'));
  m.applyChanges({ update: [{ id: 'a', desk: 'FX', mtm: 1, tag: 'x' }] });
  assert.deepEqual(heard.sort(), ['new', 'old', 'old-bus']);
  assert.equal(sent.filter((t) => t === 'drishti:rows-changed').length, 1);          // a listener on the new DOM name hears one event per emit
  assert.equal(sent.filter((t) => t === 'drishti:row-data-updated').length, 1);
  assert.equal(said.length, 1);
  assert.ok(sent.includes('drishti:rows-changed') && sent.includes('drishti:row-data-updated'));
  m.live.emit('columnVisibilityChanged', { colId: 'mtm' });
  assert.ok(sent.includes('drishti:column-visibility-changed') && sent.includes('drishti:column-visible'));
});

test('a state saved before 5.0.0 (wells values with the earlier key) reads the same as one saved now', async () => {
  const make = () => G.createGridModel({ columns: [{ field: 'desk' }, { field: 'mtm', type: 'number' }], rows: ROWS(), getRowId: (x) => x.id });
  const a = make(), b = make();
  const saved = (k) => Object.assign(b.getState(), { wells: { rows: ['desk'], columns: [], values: [{ colId: 'mtm', [k]: 'max' }], filters: [] } });
  silent(() => a.setState(saved('aggFunc')));
  await b.setState(saved('agg'));
  assert.deepEqual(a.wells.getState(), b.wells.getState());
  assert.deepEqual(a.getState().wells.values, [{ colId: 'mtm', agg: 'max' }]);   // written back with the new key only
});

test('a group\'s figures follow agg, and the earlier aggFunc gives the same figures', () => {
  const make = (col) => { const m = G.createGridModel({ columns: [{ field: 'desk' }, Object.assign({ field: 'mtm', type: 'number' }, col)], rows: ROWS(), getRowId: (x) => x.id }); m.setRowGroups(['desk']); return m; };
  const fx = (m) => Array.from({ length: m.rowCount() }, (x, i) => m.rowModel.rowAt(i)).find((r) => r.kind === 'group' && r.value === 'FX');
  assert.equal(make({}).rowModel.rowAt(0).aggregates.mtm !== undefined, true);
  const a = silent(() => make({ aggFunc: 'max' }))[0], b = make({ agg: 'max' });
  assert.deepEqual(fx(a).aggregates, fx(b).aggregates);
  assert.equal(fx(b).aggregates.mtm, 20);
});

test('pivot options: grandTotalRow in a saved state, in setPivotOptions and in the grid options is grandTotalAt', async () => {
  const make = () => G.createGridModel({ columns: [{ field: 'desk' }, { field: 'mtm', type: 'number' }], rows: ROWS(), getRowId: (x) => x.id });
  const a = make(), b = make();
  silent(() => a.setState(Object.assign(a.getState(), { pivotOptions: { grandTotalRow: 'top' } })));
  assert.equal(a.pivotExtra.grandTotalAt, 'top');
  assert.equal('grandTotalRow' in a.pivotExtra, false);
  silent(() => b.setPivotOptions({ grandTotalRow: 'bottom' }));
  assert.equal(b.pivotExtra.grandTotalAt, 'bottom');
  assert.equal(a.getState().pivotOptions.grandTotalAt, 'top');                        // written back with the new key only
  assert.equal('grandTotalRow' in a.getState().pivotOptions, false);
});

test('wells: a value dropped with the earlier key of its function keeps that function', () => {
  const m = G.createGridModel({ columns: [{ field: 'desk' }, { field: 'mtm', type: 'number' }], rows: ROWS(), getRowId: (x) => x.id });
  silent(() => m.wells.drop('mtm', 'values', undefined, { aggFunc: 'max' }));
  assert.deepEqual(m.wells.getState().values, [{ colId: 'mtm', agg: 'max' }]);
});

test('row models made directly read the earlier spellings of their options: client, server, memory datasource and columnar', () => {
  const columns = new G.ColumnModel([{ field: 'desk' }, { field: 'mtm', type: 'number' }]);
  const [client] = silent(() => new G.ClientRowModel({ columns: columns, rows: ROWS(), getRowId: (x) => x.id, groupDefaultExpanded: 1 }));
  assert.equal(client.expandLevel, 1);
  const ds = G.memoryDatasource(ROWS(), { columns: columns });
  const [server] = silent(() => new G.ServerRowModel({ datasource: ds, columns: columns, treeData: true, isServerSideGroup: () => false, getServerSideGroupKey: (r) => r.id }));
  assert.equal(server.treeData, true);                                                  // without the new names it would have refused
  const [col] = silent(() => new ColumnarRowModel({ columns: columns, rows: ROWS(), getRowId: (x) => x.id, groupDefaultExpanded: -1 }));
  assert.equal(col.expandLevel, Infinity);
});

test('the quiet form (a painter mapping the keys of an older ViewModel contract) moves the keys and says nothing', () => {
  resetDeprecations();
  const [o, said] = silent(() => G.renamedOptions({ sideBar: true, statusPanels: ['rows'] }, true));
  assert.deepEqual(o, { sidePanel: true, statusItems: ['rows'] });
  const [c, said2] = silent(() => G.renamedColumn({ field: 'x', lockPinned: true }, true));
  assert.deepEqual(c, { field: 'x', fixedPin: true });
  assert.equal(said.length + said2.length, 0);
  assert.deepEqual(deprecations(), []);
});

test('the grid\'s server request sends a group figure as agg and, until 6.0.0, as aggFunc beside it', async () => {
  const ds = G.memoryDatasource(ROWS());
  const m = G.createGridModel({ columns: [{ field: 'desk', canGroup: true }, { field: 'mtm', type: 'number', agg: 'sum', canAggregate: true }], datasource: ds, getRowId: (x) => x.id });
  m.setRowGroups(['desk']);
  assert.deepEqual(m.rowModel.valueCols, [{ colId: 'mtm', agg: 'sum', aggFunc: 'sum' }]);
});
