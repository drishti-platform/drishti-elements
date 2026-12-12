// Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>. All rights reserved.
// Drishti Elements. Proprietary: see the LICENSE file at the root of this repository.
/* Row layout (E34, no page): the height a rule gives a row, a full-width row's text and how far a cell spans. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { rowHeightRule, fullWidthRule, colSpanOf } from '../../elements/drishti-grid-view/src/drishti_index.js';

test('a height by function or by data rules; the first rule that holds wins and the height is kept within the limits', () => {
  const f = rowHeightRule({ getRowHeight: (r) => (r.KIND === 'big' ? 60 : undefined) });
  assert.equal(f({ KIND: 'big' }, 0), 60);
  assert.equal(f({ KIND: 'x' }, 1), null);
  const d = rowHeightRule({ rowHeightRules: [{ when: { field: 'KIND', op: 'eq', value: 'big' }, height: 400 }, { when: { field: 'QTY', op: 'gt', value: 5 }, height: 40 }] });
  assert.equal(d({ KIND: 'big', QTY: 9 }, 0), 160);
  assert.equal(d({ KIND: 'a', QTY: 9 }, 0), 40);
  assert.equal(d({ KIND: 'a', QTY: 1 }, 0), null);
  assert.equal(rowHeightRule({}), null);
});

test('a full-width row says its text, or nothing for an ordinary row', () => {
  const f = fullWidthRule({ fullWidthRow: { when: { field: 'KIND', op: 'eq', value: 'note' }, text: 'TEXT' } });
  assert.equal(f({ KIND: 'note', TEXT: 'Desk closed' }, 0), 'Desk closed');
  assert.equal(f({ KIND: 'trade', TEXT: 'x' }, 1), null);
  assert.equal(fullWidthRule({ fullWidthRow: (r, i) => (i === 2 ? 'Third' : null) })({}, 2), 'Third');
  assert.equal(fullWidthRule({}), null);
});

test('a column spans by number, function or data; anything under 2 is its own column', () => {
  assert.equal(colSpanOf({ colSpan: 3 }, {}, 0), 3);
  assert.equal(colSpanOf({ colSpan: (r) => r.N }, { N: 2 }, 0), 2);
  assert.equal(colSpanOf({ colSpan: { when: { field: 'A', op: 'filled' }, span: 4 } }, { A: 'x' }, 0), 4);
  assert.equal(colSpanOf({ colSpan: { when: { field: 'A', op: 'filled' }, span: 4 } }, { A: '' }, 0), 1);
  assert.equal(colSpanOf({}, {}, 0), 1);
  assert.equal(colSpanOf({ colSpan: 0 }, {}, 0), 1);
});
