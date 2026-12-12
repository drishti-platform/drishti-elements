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
/* Grid parity E22: the filter model II. Two or more conditions on one column joined by and / or (of any kinds), dates relative to today, text compared
   with case or accents as asked, the words of it, and the same filter as the data protocol's tree. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../../elements/drishti-values/src/drishti_index.js';
import * as R from '../../elements/drishti-data-rdp/src/drishti_index.js';

const NOW = { now: new Date(2026, 11, 12, 15, 0) };                                            // Saturday 2026-12-12

test('compound: and, or, and conditions of different kinds on one column', () => {
  const band = { type: 'compound', join: 'and', conditions: [{ type: 'number', op: 'gt', value: 10 }, { type: 'number', op: 'lt', value: 20 }] };
  assert.deepEqual([5, 15, 25].map((x) => V.passes(x, band)), [false, true, false]);
  const either = { type: 'compound', join: 'or', conditions: [{ type: 'number', op: 'lt', value: 10 }, { type: 'number', op: 'gt', value: 20 }] };
  assert.deepEqual([5, 15, 25].map((x) => V.passes(x, either)), [true, false, true]);
  const mixed = { type: 'compound', join: 'or', conditions: [{ type: 'set', values: ['FX'] }, { type: 'text', op: 'startsWith', value: 'ra' }] };
  assert.deepEqual(['FX', 'Rates', 'Credit'].map((x) => V.passes(x, mixed)), [true, true, false]);
  assert.equal(V.passes('x', { type: 'compound', conditions: [] }), true);                      // nothing chosen holds everything
  const nested = { type: 'compound', join: 'and', conditions: [either, { type: 'number', op: 'notEquals', value: 25 }] };
  assert.deepEqual([5, 25].map((x) => V.passes(x, nested)), [true, false]);
});

test('relative dates read by the clock', () => {
  const d = (t) => V.relativeDate(t, NOW.now);
  assert.deepEqual(['today', 'yesterday', 'tomorrow', 'today-7d', 'today+1m', 'today-1y', 'today-2w'].map(d),
    ['2026-12-12', '2026-12-11', '2026-12-13', '2026-12-05', '2027-01-12', '2025-12-12', '2026-11-28']);
  assert.deepEqual(['startOfWeek', 'endOfWeek', 'startOfMonth', 'endOfMonth', 'startOfQuarter', 'endOfQuarter', 'startOfYear', 'endOfYear'].map(d),
    ['2026-12-07', '2026-12-13', '2026-12-01', '2026-12-31', '2026-10-01', '2026-12-31', '2026-01-01', '2026-12-31']);
  assert.equal(d('2026-01-01'), null); assert.equal(d(5), null); assert.equal(d('today-7x'), null);
  const last7 = { type: 'date', op: 'between', value: 'today-7d', valueTo: 'today' };
  assert.deepEqual(['2026-12-04', '2026-12-05', '2026-12-12', '2026-12-13'].map((x) => V.passes(x, last7, NOW)), [false, true, true, false]);
  assert.equal(V.passes('2026-12-12', { type: 'date', op: 'equals', value: 'today' }, NOW), true);
});

test('text: case and accents as asked', () => {
  assert.equal(V.passes('Zürich', { type: 'text', op: 'contains', value: 'zü' }), true);       // as before: case ignored, accents count
  assert.equal(V.passes('Zürich', { type: 'text', op: 'contains', value: 'zu' }), false);
  assert.equal(V.passes('Zürich', { type: 'text', op: 'contains', value: 'zu', ignoreAccents: true }), true);
  assert.equal(V.passes('Zürich', { type: 'text', op: 'equals', value: 'ZÜRICH', caseSensitive: true }), false);
  assert.equal(V.passes('Zürich', { type: 'text', op: 'equals', value: 'Zürich', caseSensitive: true }), true);
  assert.equal(V.passes('Zürich', { type: 'text', op: 'equals', value: 'ZURICH', ignoreAccents: true }), true);
});

test('rowFilter and the words of a compound filter', () => {
  const cols = [{ id: 'px' }], value = (r, c) => r[c.id];
  const t = V.rowFilter({ px: { type: 'compound', join: 'or', conditions: [{ type: 'number', op: 'lt', value: 2 }, { type: 'number', op: 'gt', value: 8 }] } }, '', cols, value);
  assert.deepEqual([1, 5, 9].map((px) => t({ px })), [true, false, true]);
  const words = V.filterWords({ px: { type: 'compound', join: 'or', conditions: [{ type: 'number', op: 'lt', value: 2 }, { type: 'number', op: 'gt', value: 8 }] } });
  assert.equal(words, '(px < 2 or px > 8)');
});

test('toRdpFilter: the compound, the relative date and the text options as the protocol tree', () => {
  const tree = R.toRdpFilter({ px: { type: 'compound', join: 'and', conditions: [{ type: 'number', op: 'gt', value: 10 }, { type: 'number', op: 'lt', value: 20 }] } });
  assert.deepEqual(tree, { op: '&&', args: [{ op: '>', args: [{ col: 'px' }, { lit: 10 }] }, { op: '<', args: [{ col: 'px' }, { lit: 20 }] }] });
  const or = R.toRdpFilter({ d: { type: 'compound', join: 'or', conditions: [{ type: 'set', values: ['A'] }, { type: 'text', op: 'equals', value: 'b' }] } });
  assert.equal(or.op, '||');
  const rel = R.toRdpFilter({ d: { type: 'date', op: 'equals', value: 'today' } });
  assert.equal(rel.args[1].lit, V.relativeDate('today')); assert.equal(rel.args[1].type, 'date');
  const cs = R.toRdpFilter({ n: { type: 'text', op: 'equals', value: 'Ab', caseSensitive: true } });
  assert.deepEqual(cs, { op: '==', args: [{ col: 'n' }, { lit: 'Ab' }] });
  assert.throws(() => R.toRdpFilter({ n: { type: 'text', op: 'equals', value: 'x', ignoreAccents: true } }), /ignores accents/);
});
