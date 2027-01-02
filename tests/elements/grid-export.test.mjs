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
/* Grid parity E15, E16: the workbook writer II (styles, merged headings, several sheets, formulas, totals, validation, deflate), CSV options
   and the server hook. The unzip is the platform's own (zlib in Node), the parts are parsed as XML by the browser test; here the text is checked. */
import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import * as K from '../../elements/drishti-kernel/src/drishti_index.js';
import { toCsv } from '../../elements/drishti-values/src/drishti_index.js';
import * as G from '../../elements/drishti-grid-model/src/drishti_index.js';
import * as X from '../../elements/drishti-grid-export/src/drishti_index.js';

const table = (name) => ({ name: name, columns: [{ header: 'Desk', type: 'text', field: 'desk', list: ['RATES', 'FX'] }, { header: 'Qty', type: 'number', format: 'amount0', field: 'qty' }, { header: 'Day', type: 'date' }],
  rows: [['RATES', 10, '2026-12-01'], ['FX', 2.5, '2026-12-02'], ['RATES', { f: 'B2*2', v: 20 }, null]], levels: [0, 1, 1], bold: [true, false, false] });

// a tiny unzip: the central directory, stored or deflated
function unzip(bytes) {
  const b = Buffer.from(bytes), out = {};
  let e = b.length - 22;
  const n = b.readUInt16LE(e + 10);
  let at = b.readUInt32LE(e + 16);
  for (let i = 0; i < n; i++) {
    const method = b.readUInt16LE(at + 10), csize = b.readUInt32LE(at + 20), nl = b.readUInt16LE(at + 28), el = b.readUInt16LE(at + 30), cl = b.readUInt16LE(at + 32), off = b.readUInt32LE(at + 42);
    const name = b.slice(at + 46, at + 46 + nl).toString(), start = off + 30 + b.readUInt16LE(off + 26) + b.readUInt16LE(off + 28), raw = b.slice(start, start + csize);
    out[name] = (method === 8 ? zlib.inflateRawSync(raw) : raw).toString();
    at += 46 + nl + el + cl;
  }
  return out;
}

test('the part registers itself under grid.export', () => {
  assert.equal(K.provided('grid.export', 'workbook').toWorkbook, X.toWorkbook);
});

test('two sheets, the names kept unique and the sheet name cleaned', () => {
  const z = unzip(X.toWorkbook([table('Trades'), table('trades'), table('a/b')]));
  assert.match(z['xl/workbook.xml'], /name="Trades" sheetId="1"/);
  assert.match(z['xl/workbook.xml'], /name="trades 2" sheetId="2"/);
  assert.match(z['xl/workbook.xml'], /name="a b" sheetId="3"/);
  assert.ok(z['xl/worksheets/sheet3.xml']);
});

test('title, merged group headings, frozen panes, formulas, totals and a list', () => {
  const t = Object.assign(table('T'), { title: 'Book 7', groups: [{ header: 'Risk', from: 1, to: 2 }], totals: { qty: 'sum' }, freeze: { rows: 3, cols: 1 } });
  const s = unzip(X.toWorkbook([t], { borders: true }))['xl/worksheets/sheet1.xml'];
  assert.match(s, /<mergeCell ref="A1:C1"\/>/);
  assert.match(s, /<mergeCell ref="B2:C2"\/>/);
  assert.match(s, /<pane xSplit="1" ySplit="3" topLeftCell="B4" activePane="bottomRight" state="frozen"\/>/);
  assert.match(s, /<f>B2\*2<\/f><v>20<\/v>/);
  assert.match(s, /<f>SUBTOTAL\(109,B4:B6\)<\/f><v>32.5<\/v>/);
  assert.match(s, /<dataValidation type="list"[^>]*sqref="A4:A6"><formula1>"RATES,FX"<\/formula1>/);
  assert.match(s, /outlineLevel="1"/);
  assert.ok(s.indexOf('</sheetData><mergeCells') > 0 || s.indexOf('</sheetData><autoFilter') > 0, 'the parts are in the schema order');
});

test('a long list goes to a hidden sheet', () => {
  const t = table('T'); t.columns[0].list = Array.from({ length: 80 }, (x, i) => 'member-' + i);
  const z = unzip(X.toWorkbook([t]));
  assert.match(z['xl/worksheets/sheet1.xml'], /<formula1>'_lists'!\$A\$1:\$A\$80<\/formula1>/);
  assert.match(z['xl/workbook.xml'], /name="_lists" sheetId="2" state="hidden"/);
});

test('fills, fonts and a number format make one cell format each, once', () => {
  const t = table('T'); t.rowStyles = [{ fill: '#FFEEAA', color: 'C00000', italic: true }, null, { fill: '#FFEEAA', color: 'C00000', italic: true }];
  const z = unzip(X.toWorkbook([t], { header: { bold: true, fill: '1F3864', color: 'FFFFFF' } }));
  assert.match(z['xl/styles.xml'], /<fgColor rgb="FFFFEEAA"\/>/);
  assert.match(z['xl/styles.xml'], /<color rgb="FFC00000"\/>/);
  assert.equal((z['xl/styles.xml'].match(/<fgColor rgb="FFFFEEAA"/g) || []).length, 1);
});

test('deflate makes the same parts in fewer bytes', async () => {
  const t = table('T'); t.rows = Array.from({ length: 500 }, (x, i) => ['RATES', i, '2026-12-01']); t.levels = null; t.bold = null;
  const plain = X.toWorkbook([t]), packed = await X.toWorkbookDeflated([t]);
  assert.ok(packed.length < plain.length / 2, packed.length + ' vs ' + plain.length);
  assert.deepEqual(unzip(packed), unzip(plain));
});

test('CSV: separator, quote all, line ending, decimal comma, no heading, no byte-order mark', () => {
  const t = table('T');
  assert.equal(X.toCsvWith(t, { separator: ';', decimal: ',', eol: 'lf', bom: false, heading: false }).split('\n')[1], 'FX;2,5;2026-12-02');
  assert.equal(X.toCsvWith(t, { quote: 'all', bom: false }).split('\r\n')[0], '"Desk","Qty","Day"');
  assert.equal(X.toCsvWith(t, { bom: false }).split('\r\n')[3], 'RATES,20,');
  assert.throws(() => X.toCsvWith(t, { decimal: ',' }), /both/);
});

test('the model exports a workbook through the lazy part, and the server hook gets the state', async () => {
  const rows = [{ desk: 'A', qty: 1 }, { desk: 'B', qty: 2 }];
  const m = new G.GridModel({ columns: [{ field: 'desk' }, { field: 'qty', type: 'number' }], rows: rows, getRowId: (r) => r.desk });
  K.provide('grid.export', 'workbook', X.__part || K.provided('grid.export', 'workbook'), { replace: true });
  const z = unzip(await m.exportWorkbook({ sheetName: 'Out', totals: true, deflate: false }));
  assert.match(z['xl/worksheets/sheet1.xml'], /SUBTOTAL\(109,B2:B3\)/);
  const got = await m.exportOnServer((req) => req, { format: 'csv' });
  assert.equal(got.format, 'csv'); assert.deepEqual(got.columns, ['desk', 'qty']); assert.equal(got.rowCount, 2);
});

test('csv: text a spreadsheet would run as a formula is written as text; a plain number and formulas: keep are left', () => {
  const table = { columns: [{ header: '=h', type: 'text' }], rows: [['=HYPERLINK("http://x","y")'], ['@SUM(A1)'], ['+1+1'], ['-1.5'], ['+2e3'], ['-x'], ['\tt'], ['\rr'], ['a=b'], [-7], [{ f: '=1', v: '=2' }]] };
  const lines = toCsv(table, { bom: false }).split('\r\n');
  assert.deepEqual(lines, ["'=h", "\"'=HYPERLINK(\"\"http://x\"\",\"\"y\"\")\"", "'@SUM(A1)", "'+1+1", '-1.5', '+2e3', "'-x", "'\tt", "\"'\rr\"", 'a=b', '-7', "'=2", '']);
  assert.equal(toCsv({ columns: table.columns, rows: [['@SUM(A1)']] }, { bom: false, formulas: 'keep' }), '=h\r\n@SUM(A1)\r\n');
});

test('csv: a formatted number cannot be a formula, so it is written as it is', () => {
  const plain = ['-1,234.50', '+4.2%', '-$5', '+€1,000.00', '-£.5', '-¥5', '+₹12%', '-5.'];
  const other = ['-$', '-1+2', '=1', '+4.2%%', '-$-5', '-1 234', '-(5)', '-', '+,', '-1.2.3'];
  const lines = toCsv({ columns: [{ header: 'v', type: 'text' }], rows: plain.concat(other).map((v) => [v]) }, { bom: false, quote: 'needed', separator: ';' }).split('\r\n').slice(1, -1);
  assert.deepEqual(lines, plain.concat(other.map((v) => "'" + v)));
});

test('clipboard: a copied cell a spreadsheet would run as a formula is written as text, and pastes back as it was', async () => {
  const columns = [{ field: 't', type: 'text', editable: true }, { field: 'n', type: 'number' }];
  const m = new G.GridModel({ columns: columns, rows: [{ id: 'A', t: '=HYPERLINK("x")', n: -5 }] });
  m.selection.ranges = [{ r1: 0, r2: 0, c1: 0, c2: 1 }];
  assert.deepEqual(m.copyBlock(), [["'=HYPERLINK(\"x\")", '-5']]);
  assert.equal(m.copy(), "\"'=HYPERLINK(\"\"x\"\")\"\t-5");
  assert.equal(m.copy({ formulas: 'keep' }), '"=HYPERLINK(""x"")"\t-5');
  const copied = m.copy();
  await m.editing.commit([{ r: 0, c: 0, value: 'other' }]);
  assert.equal(m.cellValue(0, 0), 'other');
  await m.editing.paste(copied, { r: 0, c: 0 });
  assert.equal(m.cellValue(0, 0), '=HYPERLINK("x")');
  await m.editing.paste("'quoted", { r: 0, c: 0 });
  assert.equal(m.cellValue(0, 0), "'quoted");
  await m.editing.paste("'-5", { r: 0, c: 0 });
  assert.equal(m.cellValue(0, 0), "'-5");                              // a figure is never given a ', so this one is the reader's own
  await m.editing.paste("'+x", { r: 0, c: 0 });
  assert.equal(m.cellValue(0, 0), '+x');
});
