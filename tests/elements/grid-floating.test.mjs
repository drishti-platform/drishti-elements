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
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFloating, applyFloating } from '../../elements/drishti-grid-view/src/drishti_grid-floating.js';
import * as G from '../../elements/drishti-grid-model/src/drishti_index.js';

const NUM = { type: 'number' }, TXT = { type: 'text' }, DAT = { type: 'date' };

test('text: contains, equals, not contains, starts, ends, blank', () => {
  assert.deepEqual(parseFloating(TXT, 'ab'), { type: 'text', op: 'contains', value: 'ab' });
  assert.deepEqual(parseFloating(TXT, '=ab'), { type: 'text', op: 'equals', value: 'ab' });
  assert.deepEqual(parseFloating(TXT, '!ab'), { type: 'text', op: 'notContains', value: 'ab' });
  assert.deepEqual(parseFloating(TXT, '^ab'), { type: 'text', op: 'startsWith', value: 'ab' });
  assert.deepEqual(parseFloating(TXT, 'ab$'), { type: 'text', op: 'endsWith', value: 'ab' });
  assert.deepEqual(parseFloating(TXT, '!blank'), { type: 'blank', op: 'notBlank' });
  assert.equal(parseFloating(TXT, '  '), null);
});

test('number and date: comparisons and a range', () => {
  assert.deepEqual(parseFloating(NUM, '>=5'), { type: 'number', op: 'gte', value: '5' });
  assert.deepEqual(parseFloating(NUM, '!=5'), { type: 'number', op: 'notEquals', value: '5' });
  assert.deepEqual(parseFloating(NUM, '5..10'), { type: 'number', op: 'between', value: '5', valueTo: '10' });
  assert.deepEqual(parseFloating(NUM, '7'), { type: 'number', op: 'equals', value: '7' });
  assert.deepEqual(parseFloating(DAT, '<today'), { type: 'date', op: 'lt', value: 'today' });
});

test('applyFloating filters the rows, a bad number keeps the filter, empty text clears it', () => {
  const g = G.createGridModel({ columns: [{ field: 'id' }, { field: 'q', type: 'number' }], rows: [1, 2, 3, 4, 5].map((i) => ({ id: 'R' + i, q: i })), getRowId: (r) => r.id });
  const q = g.columns.get('q');
  assert.equal(applyFloating(g, q, '>2'), true);
  assert.equal(g.rowCount(), 3);
  assert.equal(applyFloating(g, q, '>x'), false);
  assert.equal(g.rowCount(), 3);
  assert.equal(applyFloating(g, q, '2..3'), true);
  assert.equal(g.rowCount(), 2);
  assert.equal(applyFloating(g, q, ''), true);
  assert.equal(g.rowCount(), 5);
});
