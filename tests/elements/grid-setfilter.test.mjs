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
/* The floating filter row (E24, no page): what a typed text means by the column's type, and applying it to a model. */
/* The set filter panel (E23, no page): what a set filter keeps and the filter a choice makes. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { keptBy, setFilterOf } from '../../elements/drishti-grid-view/src/drishti_grid-setfilter.js';
import * as G from '../../elements/drishti-grid-model/src/drishti_index.js';

const MEM = [{ text: 'A', value: 'A', count: 2 }, { text: 'B', value: 'B', count: 1 }, { text: 'C', value: 'C', count: 3 }, { text: '(blank)', value: null, count: 1 }];

test('no filter keeps every member; values and excluded read back', () => {
  assert.equal(keptBy(null, MEM).size, 4);
  assert.deepEqual([...keptBy({ type: 'set', values: ['A', null] }, MEM)].sort(), ['(blank)', 'A']);
  assert.deepEqual([...keptBy({ type: 'set', excluded: ['B'] }, MEM)].sort(), ['(blank)', 'A', 'C']);
});

test('all kept is no filter; few left out is excluded, few kept is values; the blank is null', () => {
  assert.equal(setFilterOf(new Set(MEM.map((x) => x.text)), MEM), null);
  assert.deepEqual(setFilterOf(new Set(['A', 'C', '(blank)']), MEM), { type: 'set', excluded: ['B'] });
  assert.deepEqual(setFilterOf(new Set(['A']), MEM), { type: 'set', values: ['A'] });
  assert.deepEqual(setFilterOf(new Set(), MEM), { type: 'set', values: [] });
  assert.deepEqual(setFilterOf(new Set(['B', 'C']), MEM), { type: 'set', excluded: ['A', null] });
});

test('the filter a choice makes filters the rows, blanks included', () => {
  const g = G.createGridModel({ columns: [{ field: 'id' }, { field: 'k' }], rows: [{ id: 1, k: 'A' }, { id: 2, k: null }, { id: 3, k: 'B' }, { id: 4, k: 'A' }], getRowId: (r) => r.id });
  const mem = g.rowModel.members('k', 100);
  const f = setFilterOf(new Set(mem.filter((x) => x.value === 'A' || x.value === null).map((x) => x.text)), mem);
  g.setFilterModel({ k: f });
  assert.equal(g.rowCount(), 3);
});
