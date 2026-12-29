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
/* Grid parity E38: theme parameters of one grid, any row height, class rules written as data. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../../elements/drishti-grid-model/src/drishti_index.js';

const cols = [{ id: 'a', field: 'a', type: 'number', cellRules: [{ when: { op: 'gt', value: 10 }, class: 'big' }, { when: { field: 'tag', op: 'eq', value: 'x' }, class: 'flagged' }] }, { id: 'tag', field: 'tag' }];
const rows = [{ a: 5, tag: 'x' }, { a: 50, tag: 'y' }];

test('a theme is custom properties for the named parameters only', () => {
  assert.deepEqual(M.themeStyle({ spacing: 4, stripe: '#eef', fontSize: '0.9em', rowLine: null }), { '--dg-pad-x': '4px', '--dg-stripe': '#eef', '--dg-font-size': '0.9em' });
  assert.throws(() => M.themeStyle({ nope: 1 }), /No theme parameter nope/);
  assert.throws(() => M.themeStyle({ stripe: 'url(http://x/y)' }), /plain length or colour/);
  assert.throws(() => M.themeStyle({ accent: 'var(--secret)' }), /plain length or colour/);
  assert.deepEqual(M.themeStyle({ accent: 'var(--d-link)' }), { '--dg-accent': 'var(--d-link)' });
});

test('a row height is any whole size from 16 to 160 and survives the saved state', () => {
  const m = M.createGridModel({ columns: cols, rows, rowHeight: 40, theme: { spacing: 2 } });
  assert.equal(m.viewport.rowHeight, 40);
  m.setDensity('terminal');
  assert.equal(m.viewport.rowHeight, 40, 'a set height outlasts a density change');
  const s = m.getState();
  assert.equal(s.rowHeight, 40);
  assert.deepEqual(s.theme, { spacing: 2 });
  m.setRowHeight(null);
  assert.equal(m.viewport.rowHeight, M.DENSITIES.terminal);
  assert.throws(() => m.setRowHeight(10), /16 to 160/);
  m.setTheme({ stripe: '#ddd', spacing: null });
  assert.deepEqual(m.theme, { stripe: '#ddd' });
  const n = M.createGridModel({ columns: cols, rows });
  n.setState(s);
  assert.equal(n.viewport.rowHeight, 40);
  assert.deepEqual(n.theme, { spacing: 2 });
});

test('class rules: data or a function, all of a list, any, not; a bad name or a throwing rule never applies', () => {
  const r = rows[1];
  assert.equal(M.classesFor({ hot: { field: 'a', op: 'gt', value: 10 }, cold: { field: 'a', op: 'lt', value: 10 } }, r, r, 1), 'hot');
  assert.equal(M.classesFor({ both: [{ field: 'a', op: 'ge', value: 50 }, { field: 'tag', op: 'eq', value: 'y' }] }, r, r, 1), 'both');
  assert.equal(M.classesFor({ some: { any: [{ field: 'tag', op: 'eq', value: 'q' }, { field: 'tag', op: 'in', value: ['y'] }] } }, r, r, 1), 'some');
  assert.equal(M.classesFor({ no: { not: { field: 'tag', op: 'eq', value: 'y' } } }, r, r, 1), '');
  assert.equal(M.classesFor({ 'bad name': () => true, ok: () => true, boom: () => { throw new Error('x'); } }, r, r, 1), 'ok');
  assert.equal(M.classesFor({ odd: (row, i) => i % 2 === 1 }, r, r, 1), 'odd');
  assert.equal(M.classesFor({ big: { op: 'between', value: [10, 60] }, empty: { op: 'empty' } }, 50, r, 1, true), 'big');
  assert.throws(() => M.compileRule({ op: 'near' }), /class rule/);
});
