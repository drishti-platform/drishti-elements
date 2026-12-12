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
/* Grid parity E39: the formula language (parsing, precedence, text and numbers, errors as values, no eval), calculated columns and cell formulas on a grid
   (reading other columns, a calculated column read by another, another row by its id, a column over the rows that pass the filters, a cycle, sorting and
   filtering by a calculated column) and that nothing here prices or adds up a server's figure. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../elements/drishti-grid-model/src/drishti_index.js';
import * as F from '../../elements/drishti-grid-formula/src/drishti_index.js';

const ctx = (vals) => ({ get: (n) => { if (!Object.prototype.hasOwnProperty.call(vals, n)) { throw new F.FormulaError('#NAME?'); } return vals[n]; }, getAt: () => { throw new F.FormulaError('#REF!'); }, column: () => [1, 2, 3, null] });
const run = (text, vals) => F.compile(text).run(ctx(vals || {}));

test('arithmetic has the usual precedence; power binds tighter than unary minus; percent and text', () => {
  assert.equal(run('=1 + 2 * 3'), 7);
  assert.equal(run('(1 + 2) * 3'), 9);
  assert.equal(run('2 ^ 3 ^ 2'), 512);
  assert.equal(run('-2 ^ 2'), -4);
  assert.equal(run('10 % 3'), 1);
  assert.equal(run('50% * 8'), 4);
  assert.equal(run('"a" & "b" & 1'), 'ab1');
  assert.equal(run('1 < 2'), true);
  assert.equal(run('"ABC" = "abc"'), true);
  assert.equal(run('1.5e2 + .5'), 150.5);
});

test('names: bare, bracketed and functions; a blank is 0, number text is a number', () => {
  assert.equal(run('NOTIONAL * RATE / 10000', { NOTIONAL: 2000000, RATE: 25 }), 5000);
  assert.equal(run('[Net P&L] + 1', { 'Net P&L': 4 }), 5);
  assert.equal(run('A + B', { A: null, B: '2,500' }), 2500);
  assert.equal(run('ROUND(2.345, 2)'), 2.35);
  assert.equal(run('ROUND(-2.5)'), -3);
  assert.equal(run('IF(A > 0, "up", "down")', { A: -1 }), 'down');
  assert.equal(run('MAX(1, 5, 3) - MIN(4, 2)'), 3);
  assert.equal(run('SUMC(X) + COUNTC(X)'), 9);
  assert.equal(run('COALESCE(A, B, 7)', { A: null, B: '' }), 7);
  assert.equal(run('UPPER("ab") & LEN("abc")'), 'AB3');
});

test('an error is a value: divide by zero, unknown name, text for a number, a bad formula; IFERROR catches', () => {
  assert.equal(run('1 / 0'), '#DIV/0!');
  assert.equal(run('NOPE + 1'), '#NAME?');
  assert.equal(run('FOO(1)'), '#NAME?');
  assert.equal(run('"x" * 2'), '#VALUE!');
  assert.equal(run('1 +'), '#ERR!');
  assert.equal(run('1 $ 2'), '#ERR!');
  assert.equal(run('IFERROR(1 / 0, -1)'), -1);
  assert.equal(run('SQRT(-1)'), '#VALUE!');
  assert.equal(run('X@T9'), '#REF!');
});

test('there is no eval: a formula cannot reach anything but its context', () => {
  assert.equal(run('process.exit(1)'), '#NAME?');
  assert.equal(run('constructor'), '#NAME?');
  assert.equal(run('globalThis'), '#NAME?');
});

const COLS = [{ field: 'id' }, { field: 'NOTIONAL', type: 'number' }, { field: 'RATE', type: 'number' }, { field: 'FEE', type: 'number', additive: false },
  { field: 'COST', header: 'Cost', formula: 'NOTIONAL * RATE / 10000' }, { field: 'NET', formula: 'COST - 1' }, { field: 'LOOPA', formula: 'LOOPB + 1' }, { field: 'LOOPB', formula: 'LOOPA + 1' },
  { field: 'SHARE', formula: 'IFERROR(NOTIONAL / SUMC(NOTIONAL), 0)', type: 'number' }];
const rows = [{ id: 'T1', NOTIONAL: 1000000, RATE: 20, FEE: 5 }, { id: 'T2', NOTIONAL: 3000000, RATE: 10, FEE: 5 }, { id: 'T3', NOTIONAL: 0, RATE: 5, FEE: 5 }];
const grid = (extra) => G.createGridModel(Object.assign({ columns: COLS, rows: rows, getRowId: (r) => r.id }, extra));
const col = (g, id) => g.shownColumns().findIndex((c) => c.id === id);

test('calculated columns: read the row, one another, the rows that pass the filters, a cycle', async () => {
  const g = grid();
  await g.formulaAsk;
  const v = (r, id) => g.cellValue(r, col(g, id));
  assert.equal(v(0, 'COST'), 2000);
  assert.equal(v(1, 'COST'), 3000);
  assert.equal(v(0, 'NET'), 1999);
  assert.equal(v(0, 'LOOPA'), '#CYCLE!');
  assert.equal(g.columns.get('COST').type, 'number');
  assert.equal(g.columns.get('COST').editable, false);
  assert.equal(v(0, 'SHARE'), 0.25);
  g.setFilterModel({ id: { type: 'text', op: 'equals', value: 'T1' } });
  assert.equal(g.rowCount(), 1);
  assert.equal(g.cellValue(0, col(g, 'SHARE')), 1, 'the column function reads the rows that pass');
});

test('a calculated column sorts, filters and groups like any column', async () => {
  const g = grid();
  await g.formulaAsk;
  g.setSortModel([{ colId: 'COST', sort: 'desc' }]);
  assert.deepEqual([0, 1, 2].map((r) => g.rowAt(r).row.id), ['T2', 'T1', 'T3']);
  g.setSortModel([]);
  g.setFilterModel({ COST: { type: 'number', op: 'gt', value: 2500 } });
  assert.deepEqual([g.rowAt(0).row.id], ['T2']);
});

test('a server\'s figure is not added up by a column function; a name that is no column is #NAME?', async () => {
  const g = grid({ columns: COLS.concat([{ field: 'BAD', formula: 'SUMC(FEE)' }, { field: 'MISS', formula: 'NOPE * 2' }]) });
  await g.formulaAsk;
  assert.equal(g.cellValue(0, col(g, 'BAD')), '#VALUE!');
  assert.equal(g.cellValue(0, col(g, 'MISS')), '#NAME?');
});

test('cell formulas: a supplied "=..." text is a formula of its row, another row by id; the formula text stays reachable', async () => {
  const data = [{ id: 'T1', A: 10, B: '=A * 2' }, { id: 'T2', A: 5, B: '=A + A@T1' }, { id: 'T3', A: 1, B: '=1/0' }, { id: 'T4', A: 'x', B: 'plain' }];
  const g = G.createGridModel({ columns: [{ field: 'id' }, { field: 'A', type: 'number' }, { field: 'B' }], rows: data, getRowId: (r) => r.id, cellFormulas: true });
  await g.formulaAsk;
  assert.deepEqual([0, 1, 2, 3].map((r) => g.cellValue(r, 2)), [20, 15, '#DIV/0!', 'plain']);
  assert.equal(g.formulas.formulaOf(data[1], 'B'), '=A + A@T1');
  assert.equal(g.formulas.formulaOf(data[3], 'B'), null);
  assert.equal(g.formulas.errors(), 1);
  data[0].A = 100;
  assert.equal(g.cellValue(1, 2), 105, 'a change of a supplied value is read at once');
});

test('a formula typed into a cell is kept as text (a number column too)', async () => {
  const G2 = await import('../../elements/drishti-grid-model/src/drishti_index.js');
  const g = G2.createGridModel({ columns: [{ field: 'id' }, { field: 'A', type: 'number', editable: true }], rows: [{ id: 'T1', A: 3 }], getRowId: (r) => r.id, cellFormulas: true });
  await g.formulaAsk;
  assert.deepEqual(G2.parseCellText(g.columns.get('A'), '= 2 * 3'), { value: '= 2 * 3', error: null });
  assert.equal(G2.parseCellText(g.columns.get('A'), '1.5m').value, 1500000);
});
