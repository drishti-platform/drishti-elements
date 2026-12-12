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
/* Grid parity E44: the page setup, the pagination both outputs share, the PDF (structure, text, page count, repeated heading row, footer tokens, fit to width or split into
   column bands, right-aligned numbers, RTL), and the print document (@page, repeated thead, rows that do not split). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { toPdf, printHtml, layout, pageSetup, textWidth } from '../../elements/drishti-grid-export/src/drishti_index.js';

const table = (n, cols) => {
  const columns = [{ header: 'Desk', type: 'text' }, { header: 'Notional', type: 'number', format: 'amount0', width: 120 }].concat(Array.from({ length: cols || 0 }, (_, i) => ({ header: 'Col ' + i, type: 'number' })));
  return { columns: columns, rows: Array.from({ length: n }, (_, i) => ['Desk ' + i, 1000 * i + 0.5].concat(Array.from({ length: cols || 0 }, (_, k) => i * k))), levels: Array.from({ length: n }, () => 0), bold: Array.from({ length: n }, (_, i) => i === n - 1) };
};
const text = (b) => Buffer.from(b).toString('latin1');

test('page setup: defaults, a bad paper falls back, margins as a number, a bad fit is the width', () => {
  const s = pageSetup({ paper: 'nonsense', margins: 20, fit: 9, fontSize: 1 });
  assert.equal(s.paper, 'a4'); assert.deepEqual(s.margins, { top: 20, right: 20, bottom: 20, left: 20 }); assert.equal(s.fit, 'width'); assert.equal(s.fontSize, 8);
  assert.equal(pageSetup({ fit: 'none' }).fit, 'none'); assert.equal(pageSetup({ fit: 0.8 }).fit, 0.8);
  assert.equal(pageSetup({ footer: { left: 'x' } }).footer.left, 'x');
});

test('layout: rows page by the room on a page, the heading row repeats, orientation follows the width of the table', () => {
  const a = layout(table(300), { paper: 'a4', orientation: 'portrait' });
  assert.equal(a.page[0] < a.page[1], true);
  assert.ok(a.pages.length > 4 && a.pages.length < 12, 'pages ' + a.pages.length);
  assert.equal(a.pages.reduce((n, p) => n + (p.to - p.from), 0), 300);
  assert.equal(a.pages[1].from, a.pages[0].to);
  const wide = layout(table(5, 12), {});
  assert.equal(wide.page[0] > wide.page[1], true, 'a wide table is landscape');
  const no = layout(table(300), { repeatHeader: false, orientation: 'portrait' });
  assert.ok(no.pages.length <= a.pages.length);
});

test('layout: a wide table is shrunk to the width, or split into bands of columns with the first column repeated', () => {
  const t = table(10, 30);
  const fit = layout(t, { fit: 'width', orientation: 'landscape' });
  assert.equal(fit.bands.length >= 1, true); assert.ok(fit.scale < 1 && fit.scale >= 0.4);
  const sum = fit.widths.reduce((a, b) => a + b, 0);
  if (fit.bands.length === 1) { assert.ok(sum <= fit.page[0] - fit.margins.l - fit.margins.r + 1); }
  const none = layout(t, { fit: 'none', orientation: 'portrait' });
  assert.ok(none.bands.length > 1); assert.ok(none.bands.every((b) => b[0] === 0), 'the first column is on every band');
  assert.equal(none.pages.length, none.bands.length);
});

test('PDF: a valid file with the pages, the text, the repeated heading row and the footer tokens', () => {
  const b = toPdf(table(120), { title: 'Desk report', orientation: 'portrait', date: '2026-12-12', header: { right: '{date}' } });
  const t = text(b);
  assert.equal(t.slice(0, 8), '%PDF-1.4'); assert.ok(t.trimEnd().endsWith('%%EOF'));
  const pages = (t.match(/\/Type \/Page /g) || []).length, n = Number(/\/Count (\d+)/.exec(t)[1]);
  assert.equal(pages, n); assert.ok(n >= 3);
  assert.ok(t.includes('/BaseFont /Helvetica-Bold'));
  assert.equal((t.match(/\/Type \/Page /g) || []).length, n);
  const hexOf = (s) => '<' + Buffer.from(s, 'latin1').toString('hex') + '>';
  assert.equal(t.split(hexOf('Notional') + ' Tj').length - 1, n, 'the heading row is on every page');
  assert.ok(t.includes(hexOf('Page ' + n + ' of ' + n) + ' Tj'));
  assert.ok(t.includes(hexOf('2026-12-12') + ' Tj'));
  assert.equal(t.split(hexOf('Desk report') + ' Tj').length - 1, 2 /* title on the first page; the footer's {title} on every page */ + n - 1);
  const xref = Number(/startxref\n(\d+)/.exec(t)[1]);
  assert.equal(t.slice(xref, xref + 4), 'xref', 'startxref points at the table');
  const off = Number(t.split('\n').find((l) => /^\d{10} 00000 n/.test(l)).slice(0, 10));
  assert.equal(t.slice(off, off + 7), '1 0 obj', 'an object offset is exact');
});

test('PDF: numbers are formatted and right-aligned, text the font lacks becomes ?, a long text is cut with an ellipsis', () => {
  const t = { columns: [{ header: 'Name', type: 'text', width: 60 }, { header: 'Qty', type: 'number', format: 'amount0' }], rows: [['A very long name that cannot fit in sixty pixels at all', 1234567.4], ['中', -5]], levels: [0, 0], bold: [false, false] };
  const s = text(toPdf(t, { orientation: 'portrait' }));
  const hexOf = (x) => '<' + Buffer.from(x, 'latin1').toString('hex') + '>';
  assert.ok(s.includes(hexOf('1,234,567') + ' Tj'), 'the named format is applied');
  assert.ok(s.includes(hexOf('?') + ' Tj'));
  assert.ok(/85> Tj/.test(s), 'an ellipsis (WinAnsi 133)');
  assert.ok(textWidth('Notional', 10) > textWidth('Qty', 10)); assert.ok(textWidth('Qty', 10, true) > textWidth('Qty', 10));
});

test('PDF: RTL puts the first column on the right; an empty table is one page with its heading', () => {
  const t = table(3);
  const ltr = text(toPdf(t, { orientation: 'portrait' })), rtl = text(toPdf(t, { orientation: 'portrait', dir: 'rtl' }));
  assert.notEqual(ltr, rtl);
  const e = text(toPdf({ columns: t.columns, rows: [], levels: [], bold: [] }, {}));
  assert.equal(Number(/\/Count (\d+)/.exec(e)[1]), 1);
});

test('print document: @page size and margins, the heading row in a repeated thead, rows that do not split, tokens in the margin boxes, escaping', () => {
  const t = table(3);
  t.rows[0][0] = '<b>x</b> & "y"';
  const h = printHtml(t, { paper: 'letter', orientation: 'landscape', margins: 10, title: 'A "title"', footer: { right: 'Page {page} of {pages}', left: '{title}' }, zebra: true });
  assert.ok(h.includes('size: LETTER landscape')); assert.ok(h.includes('margin: 10mm 10mm 10mm 10mm'));
  assert.ok(h.includes('<thead><tr><th>Desk</th>')); assert.ok(h.includes('page-break-inside: avoid')); assert.ok(h.includes('thead { display: table-header-group; }'));
  assert.ok(h.includes('@bottom-right { content: "Page " counter(page) " of " counter(pages)'));
  assert.ok(h.includes('&lt;b&gt;x&lt;/b&gt; &amp; &quot;y&quot;') || h.includes('&lt;b&gt;x&lt;/b&gt; &amp; "y"'));
  assert.ok(!h.includes('<b>x</b>'));
  assert.ok(h.includes('class="n"') && h.includes('class="b"'));
  assert.ok(printHtml(t, { dir: 'rtl' }).includes('<html dir="rtl">'));
  assert.ok(!printHtml(t, { repeatHeader: false }).includes('<thead><tr>'));
});
