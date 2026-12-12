// Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>. All rights reserved.
// Drishti Elements. Proprietary: see the LICENSE file at the root of this repository.
/* Column groups that open and close (E19, no page): a column's columnGroupShow decides when it shows, and the state keeps the closed groups. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../elements/drishti-grid-model/src/drishti_index.js';

const cols = () => [{ field: 'DESK' }, { field: 'QTY', type: 'number', group: 'Size', columnGroupShow: 'closed' },
  { field: 'LOW', type: 'number', group: 'Size', columnGroupShow: 'open' }, { field: 'HIGH', type: 'number', group: 'Size', columnGroupShow: 'open' }, { field: 'PX', type: 'number', group: 'Size' }];
const ids = (m) => m.shownColumns().map((c) => c.id).join(',');
const model = (o) => new G.GridModel(Object.assign({ columns: cols(), rows: [{ DESK: 'A', QTY: 1, LOW: 0, HIGH: 2, PX: 5 }] }, o || {}));

test('an open group shows its open columns and always columns, a closed one its closed columns', () => {
  const m = model();
  assert.equal(ids(m), 'DESK,LOW,HIGH,PX');
  m.columns.setGroupOpen('Size', false);
  assert.equal(ids(m), 'DESK,QTY,PX');
  m.columns.setGroupOpen('Size');
  assert.equal(ids(m), 'DESK,LOW,HIGH,PX');
});

test('only a group with a columnGroupShow column can open and close', () => {
  assert.deepEqual(model().columns.collapsibleGroups(), ['Size']);
  assert.deepEqual(new G.GridModel({ columns: [{ field: 'A', group: 'G' }, { field: 'B', group: 'G' }], rows: [] }).columns.collapsibleGroups(), []);
});

test('columnGroupsClosed starts a group closed, and the state keeps and gives back the closed groups', async () => {
  const m = model({ columnGroupsClosed: ['Size'] });
  assert.equal(ids(m), 'DESK,QTY,PX');
  const s = m.getState();
  assert.deepEqual(s.closedGroups, ['Size']);
  const n = model();
  await n.setState(s);
  assert.equal(ids(n), 'DESK,QTY,PX');
  m.columns.setGroupOpen('Size', true);
  await n.setState(m.getState());
  assert.equal(ids(n), 'DESK,LOW,HIGH,PX');
});

test('opening and closing tells the grid its columns changed', () => {
  const m = model();
  let n = 0;
  m.events.on('changed', (p) => { if (p.what === 'columns') { n++; } });
  m.columns.setGroupOpen('Size', false);
  m.columns.setGroupOpen('Size', false);      // no change: no event
  assert.equal(n, 1);
});
