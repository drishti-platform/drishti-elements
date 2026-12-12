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
/* Row spanning (grid parity E34), no page: how many rows a cell takes (a number, a function, data), where the span that covers a row starts. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../elements/drishti-grid-tools/src/drishti_index.js';

test('rowSpanOf: a number, a function of the record and place, data with a rule; anything else is 1', () => {
  assert.equal(T.rowSpanOf({ rowSpan: 3 }, { a: 1 }, 0), 3);
  assert.equal(T.rowSpanOf({ rowSpan: (r, i) => (i % 2 ? 1 : 2) }, { a: 1 }, 0), 2);
  assert.equal(T.rowSpanOf({ rowSpan: (r, i) => (i % 2 ? 1 : 2) }, { a: 1 }, 1), 1);
  assert.equal(T.rowSpanOf({ rowSpan: { when: { field: 'k', op: 'eq', value: 'x' }, span: 4 } }, { k: 'x' }, 0), 4);
  assert.equal(T.rowSpanOf({ rowSpan: { when: { field: 'k', op: 'eq', value: 'x' }, span: 4 } }, { k: 'y' }, 0), 1);
  assert.equal(T.rowSpanOf({}, { a: 1 }, 0), 1);
  assert.equal(T.rowSpanOf({ rowSpan: 0 }, { a: 1 }, 0), 1);
  assert.equal(T.rowSpanOf({ rowSpan: () => { throw new Error('x'); } }, { a: 1 }, 0), 1, 'a host function that fails spans nothing');
  assert.equal(T.rowSpanOf({ rowSpan: 3 }, null, 0), 1);
});

test('spanCovering: the row a span starts at; rows a span does not reach are their own', () => {
  const at = (k) => (k % 5 === 0 ? 3 : 1);                       // spans start at 0, 5, 10 and take 3 rows
  assert.deepEqual(T.spanCovering(at, 0, 0), { start: 0, span: 3 });
  assert.deepEqual(T.spanCovering(at, 2, 0), { start: 0, span: 3 });
  assert.deepEqual(T.spanCovering(at, 3, 0), { start: 3, span: 1 }, 'past the span');
  assert.deepEqual(T.spanCovering(at, 11, 0), { start: 10, span: 3 });
  assert.deepEqual(T.spanCovering(at, 12, 11), { start: 12, span: 1 }, 'the start is above what was looked at');
  assert.deepEqual(T.spanCovering((k) => (k === 2 ? 10 : 1), 8, 0), { start: 2, span: 10 });
});
