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
/* Clipboard II, the model (no page): the HTML table form both ways (a spreadsheet's table lands typed), a block repeated over a larger
   range, several ranges, named processors, a masked cell copied as its mask words, cut as one undo step. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../elements/drishti-grid-model/src/drishti_index.js';
import * as P from '../../elements/drishti-grid-clipboard/src/drishti_index.js';

const COLS = [{ field: 'id' }, { field: 'desk', editable: true }, { field: 'qty', header: 'Quantity', type: 'number', editable: true },
  { field: 'day', type: 'date', editable: true }, { field: 'mtm', type: 'number' }, { field: 'secret', type: 'number', restricted: 'entitlement' }];
const rows = () => Array.from({ length: 6 }, (x, i) => ({ id: 'R' + i, desk: 'D' + i, qty: i + 1, day: '2026-11-0' + (i + 1), mtm: i * 10, secret: 99 }));
const grid = (o) => G.createGridModel(Object.assign({ columns: COLS, rows: rows(), getRowId: (r) => r.id }, o));
const SHEET = '<html><body><table border=0><tr><td>Rates</td><td x:num="1250.5">1,250.5</td><td>6 Nov 2026</td></tr>' +
  '<tr><td>FX&nbsp;spot</td><td>(300)</td><td colspan=1>07/11/2026</td></tr></table></body></html>';

test('an HTML table is read as rows of text; a table written is read back; no table is null', () => {
  assert.deepEqual(P.parseHtmlTable(SHEET), [['Rates', '1,250.5', '6 Nov 2026'], ['FX spot', '(300)', '07/11/2026']]);
  const block = [['a<b', 'x & "y"'], ['two\nlines', '']];
  assert.deepEqual(P.parseHtmlTable(P.toHtmlTable(block)), block);
  assert.deepEqual(P.parseHtmlTable('<table><tr><th colspan=2>H</th></tr><tr><td rowspan=2>a</td><td>b</td></tr><tr><td>c</td></tr></table>'), [['H', 'H'], ['a', 'b'], ['a', 'c']]);
  assert.equal(P.parseHtmlTable('<p>just text</p>'), null);
});

test('a spreadsheet\'s table pasted lands typed, one transaction, one undo', async () => {
  const g = grid();
  const res = await g.editing.pasteBlock(P.parseHtmlTable(SHEET), { r: 0, c: 1 });
  assert.equal(res.pasted, 6); assert.deepEqual(res.problems, []);
  assert.equal(g.cellValue(0, 1), 'Rates'); assert.equal(g.cellValue(0, 2), 1250.5); assert.equal(g.cellValue(0, 3), '2026-11-06');
  assert.equal(g.cellValue(1, 2), -300); assert.equal(g.cellValue(1, 3), '2026-11-07');
  await g.editing.undo();
  assert.equal(g.cellValue(0, 2), 1); assert.equal(g.cellValue(1, 1), 'D1');
});

test('a 2 by 2 block pasted into a 4 by 4 range repeats; a larger block is not cut; one value still fills', async () => {
  const g = grid();
  const res = await g.editing.paste('p\t10\nq\t20', { r: 0, c: 1, r2: 3, c2: 2 });
  assert.equal(res.pasted, 8);
  assert.deepEqual([0, 1, 2, 3].map((r) => g.cellValue(r, 1)), ['p', 'q', 'p', 'q']);
  assert.deepEqual([0, 1, 2, 3].map((r) => g.cellValue(r, 2)), [10, 20, 10, 20]);
  const wide = await g.editing.paste('x\t8\t2026-12-01', { r: 4, c: 1, r2: 4, c2: 1 });   // wider than the one-cell range: as it is
  assert.equal(wide.pasted, 3);
  assert.equal(g.cellValue(4, 1), 'x'); assert.equal(g.cellValue(4, 2), 8); assert.equal(g.cellValue(4, 3), '2026-12-01');
  await g.editing.paste('7', { r: 0, c: 2, r2: 5, c2: 2 });
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((r) => g.cellValue(r, 2)), [7, 7, 7, 7, 7, 7]);
});

test('several ranges: the block lands in each, and a cell in two ranges is written once', async () => {
  const g = grid();
  const res = await g.editing.pasteBlock([['Z']], [{ r: 0, c: 1, r2: 1, c2: 1 }, { r: 1, c: 1, r2: 2, c2: 1 }]);
  assert.equal(res.pasted, 3);
  assert.deepEqual([0, 1, 2, 3].map((r) => g.cellValue(r, 1)), ['Z', 'Z', 'Z', 'D3']);
});

test('named processors change the text on the way out and on the way in', async () => {
  const g = grid({ clipboard: { processCellForClipboard: (c) => (c.columnId === 'desk' ? c.text.toLowerCase() : c.text), processCellFromClipboard: (c) => String(c.value).toUpperCase() } });
  g.selection.startRange(0, 1); g.selection.extendRange(1, 2);
  assert.equal(g.copy(), 'd0\t1\nd1\t2');
  await g.editing.paste('abc', { r: 2, c: 1 });
  assert.equal(g.cellValue(2, 1), 'ABC');
});

test('a masked cell copies as its mask words, never the value, in both forms', () => {
  const g = grid();
  g.selection.startRange(0, 4); g.selection.extendRange(0, 5);
  const t = g.copy();
  assert.doesNotMatch(t, /99/); assert.match(t, /Restricted/);
  const html = P.toHtmlTable(g.copyBlock());
  assert.doesNotMatch(html, /99/);
  assert.match(html, /^<table><tr><td>0<\/td><td>Restricted/);
});

test('cut: the editable cells of several ranges emptied as one transaction, the others kept', async () => {
  const g = grid();
  const ranges = [{ r1: 0, r2: 1, c1: 1, c2: 2 }, { r1: 3, r2: 3, c1: 4, c2: 4 }];
  const res = await g.editing.clearRanges(ranges);
  assert.equal(res.transaction.edits.length, 4);
  assert.equal(g.cellValue(0, 1), null); assert.equal(g.cellValue(3, 4), 30);       // mtm is not editable
  await g.editing.undo();
  assert.equal(g.cellValue(0, 1), 'D0'); assert.equal(g.cellValue(1, 2), 2);
});

test('Ctrl+X is the cut key', () => {
  const g = grid(); g.navigator.setFocus(0, 1);
  assert.equal(g.key({ key: 'x', ctrlKey: true }).action, 'cut');
});
