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
/* A ViewModel chart panel (DataChart, contract 1.1 and 1.7) under Node: the ONE option builder. A chart panel's type, fields and keys are read with the rows of its
   dataset into the visual and the answer that drishti-chart's report part draws, so each type draws the SAME series, marks and colours as the report visual of the same
   figures (the parity tests), and the contract-1.7 types and keys (combo, funnel, box, calendar; secondary, split, highlight, toneBy, selected) are the server's figures
   and flags arranged, nothing added up. The drawn pictures are the browser tests'. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../../elements/drishti-chart-report/src/drishti_index.js';
import * as V from '../../elements/drishti-views-core/src/drishti_index.js';

const T = { ink: '#111111', muted: '#777777', border: '#dddddd', surface: '#ffffff', 'surface-2': '#f4f4f4', link: '#1f5fbf', pos: '#2e8b57', neg: '#c62828', mono: 'monospace' };
const TONES = { pos: '#2e8b57', neg: '#c62828', warn: '#d9822b', ok: '#2ca02c', bad: '#8c564b' };
const fmt = (v, name, masked) => (v == null ? (masked ? '•••' : '–') : String(v));
const env = (o) => Object.assign({ t: T, palette: ['#a00001', '#a00002', '#a00003'], fmt, compact: (v) => String(v), numFmt: () => null, label: (f) => f, toneColour: (w) => TONES[w] || null }, o || {});
const answer = (names, rows, meta) => ({ columns: names.map((name) => ({ name })), rows, meta: meta || {} });
const values = (s) => s.data.map((d) => (d && typeof d === 'object' && 'value' in d ? d.value : d));
const plain = (x) => JSON.parse(JSON.stringify(x));
const ROWS = [{ desk: 'FX', pnl: 10, var: 3, region: 'EU' }, { desk: 'Rates', pnl: -4, var: 2, region: 'EU' }, { desk: 'Credit', pnl: 7, var: 5, region: 'US' }];
const DESKS = answer(['desk', 'pnl', 'var'], [['FX', 10, 3], ['Rates', -4, 2], ['Credit', 7, 5]]);
const y = (...fs) => fs.map((field) => ({ field }));

test('the report part says which chart panels it draws', () => {
  assert.equal(R.viaReport({ type: 'heatmap', x: 'a', y: y('b') }), true);           // every type of the schema: no second builder is left
  assert.equal(R.viaReport({ type: 'bar', x: 'a', y: y('b') }), true);
  assert.equal(R.viaReport({ type: 'histogram', y: y('b') }), true);
  assert.equal(R.viaReport({ type: 'scatter', x: 'a', y: y('b') }), true);
});

// ---- parity: the panel and the report visual of the same figures give the same series --------------------------------------------------------------

const PARITY = [
  ['bar (lying down)', { type: 'bar', horizontal: true, x: 'desk', y: y('pnl') }, { type: 'bar', wells: { axis: ['desk'], values: ['pnl'] } }],
  ['column', { type: 'bar', x: 'desk', y: y('pnl', 'var') }, { type: 'column', wells: { axis: ['desk'], values: ['pnl', 'var'] } }],
  ['line', { type: 'line', x: 'desk', y: y('pnl') }, { type: 'line', wells: { axis: ['desk'], values: ['pnl'] } }],
  ['area', { type: 'area', x: 'desk', y: y('pnl') }, { type: 'area', wells: { axis: ['desk'], values: ['pnl'] } }],
  ['combo', { type: 'combo', x: 'desk', y: y('pnl'), secondary: y('var') }, { type: 'combo', wells: { axis: ['desk'], values: ['pnl'], secondary: ['var'] } }],
  ['pie', { type: 'pie', x: 'desk', y: y('pnl') }, { type: 'pie', wells: { axis: ['desk'], values: ['pnl'] } }],
  ['donut', { type: 'donut', x: 'desk', y: y('var') }, { type: 'donut', wells: { axis: ['desk'], values: ['var'] } }],
  ['stacked column', { type: 'bar', x: 'desk', y: y('pnl', 'var'), stack: 'sum' }, { type: 'column', wells: { axis: ['desk'], values: ['pnl', 'var'] }, format: { stacked: true } }]
];
for (const [name, panel, visual] of PARITY) {
  test('chart panel ' + name + ' draws the series the report visual of the same figures draws', () => {
    const a = R.panelOption(panel, ROWS, env(), { id: 'v' });
    const b = R.reportOption(Object.assign({ id: 'v' }, visual), DESKS, env());
    assert.ok(a && a.option, name);
    assert.deepEqual(plain(a.option.series), plain(b.option.series));
    assert.deepEqual(plain(a.marks.items), plain(b.marks.items));
  });
}

test('chart panel heatmap: the second field is the rows of the grid, the figure the shade', () => {
  const rows = [{ desk: 'FX', ccy: 'USD', pnl: 1 }, { desk: 'FX', ccy: 'EUR', pnl: 2 }, { desk: 'Rates', ccy: 'USD', pnl: 3 }];
  const a = R.panelOption({ type: 'heatmap', x: 'desk', by: 'ccy', y: y('pnl') }, rows, env(), { id: 'h' });
  const b = R.reportOption({ id: 'h', type: 'heatmap', wells: { axis: ['desk'], legend: ['ccy'], values: ['pnl'] } }, answer(['desk', 'ccy', 'pnl'], rows.map((r) => [r.desk, r.ccy, r.pnl])), env());
  assert.deepEqual(plain(a.option.series), plain(b.option.series));
});

// ---- the contract-1.7 types ---------------------------------------------------------------------------------------------------------------------

test('combo: the first figures are bars on the first axis, secondary are lines on the second', () => {
  const b = R.panelOption({ type: 'combo', x: 'desk', y: y('pnl'), secondary: y('var') }, ROWS, env(), { id: 'c' });
  assert.deepEqual(b.option.series.map((s) => [s.name, s.type, s.yAxisIndex, values(s)]), [['pnl', 'bar', 0, [10, -4, 7]], ['var', 'line', 1, [3, 2, 5]]]);
  assert.equal(b.option.yAxis.length, 2);
});

test('funnel: one bar per stage in the order of the rows (the server ranked them), not sorted again', () => {
  const rows = [{ stage: 'Visit', n: 100 }, { stage: 'Trial', n: 300 }, { stage: 'Paid', n: 50 }];
  const b = R.panelOption({ type: 'funnel', x: 'stage', y: y('n') }, rows, env(), { id: 'f' });
  assert.equal(b.option.series[0].type, 'funnel');
  assert.equal(b.option.series[0].sort, 'none');
  assert.deepEqual(b.option.series[0].data.map((d) => [d.name, d.value]), [['Visit', 100], ['Trial', 300], ['Paid', 50]]);
  assert.equal(R.reportOption({ id: 'f', type: 'funnel', wells: { axis: ['stage'], values: ['n'] } }, answer(['stage', 'n'], rows.map((r) => [r.stage, r.n])), env()).option.series[0].sort, 'descending');
});

test('box: the five figures are the rows\' own, in the order min, q1, median, q3, max', () => {
  const rows = [{ g: 'A', lo: 1, q1: 2, med: 3, q3: 4, hi: 9 }, { g: 'B', lo: 0, q1: 1, med: 2, q3: 5, hi: 6 }];
  const b = R.panelOption({ type: 'box', x: 'g', y: y('lo', 'q1', 'med', 'q3', 'hi') }, rows, env(), { id: 'b' });
  assert.equal(b.option.series[0].type, 'boxplot');
  assert.deepEqual(b.option.series[0].data.map((d) => d.value), [[1, 2, 3, 4, 9], [0, 1, 2, 5, 6]]);
  assert.deepEqual(b.option.xAxis.data, ['A', 'B']);
  assert.equal(b.marks.items[0].label, 'A');
  assert.match(b.marks.items[0].text, /median 3/);
});

test('calendar: one cell per day from the first day to the last, shaded by the figure', () => {
  const rows = [{ day: '2026-01-12', cnt: 3 }, { day: '2026-01-14', cnt: 1 }, { day: '2026-01-13', cnt: 8 }];
  const b = R.panelOption({ type: 'calendar', x: 'day', y: y('cnt') }, rows, env(), { id: 'd' });
  assert.deepEqual(b.option.calendar.range, ['2026-01-12', '2026-01-14']);
  assert.deepEqual(b.option.series[0].data.map((d) => d.value), [['2026-01-12', 3], ['2026-01-14', 1], ['2026-01-13', 8]]);
  assert.equal(b.option.series[0].coordinateSystem, 'calendar');
  assert.equal(b.option.visualMap.max, 8);
  assert.equal(b.marks.items.length, 3);
  assert.deepEqual(plain(R.panelOption({ type: 'calendar', x: 'day', y: y('cnt') }, [], env(), { id: 'd' })).empty.length > 0, true);
});

// ---- the contract-1.7 keys ----------------------------------------------------------------------------------------------------------------------

test('split: one small chart per value of the field, the figures of each', () => {
  const b = R.panelOption({ type: 'bar', x: 'desk', y: y('pnl'), split: 'region' }, ROWS, env(), { id: 's' });
  assert.equal(b.multiples.count, 2);
  assert.equal(b.multiples.split, 'region');
  assert.deepEqual(b.option.title.map((t) => t.text), ['EU', 'US']);
  assert.equal(b.option.series.length, 2);
});

test('highlight: the part of the first figure that belongs to the selection, over the faded whole', () => {
  const rows = ROWS.map((r, i) => Object.assign({}, r, { part: [4, 1, 2][i] }));
  const b = R.panelOption({ type: 'bar', x: 'desk', y: y('pnl'), highlight: 'part' }, rows, env(), { id: 'h' });
  const whole = b.option.series.find((s) => s.name === 'pnl'), over = b.option.series.find((s) => s.name === '__highlight');
  assert.deepEqual(values(whole), [10, -4, 7]);
  assert.deepEqual(whole.data.map((d) => d.itemStyle.opacity), [0.35, 0.35, 0.35]);
  assert.deepEqual(values(over), [4, 1, 2]);
  assert.equal(R.panelOption({ type: 'bar', x: 'desk', y: y('pnl') }, rows, env(), { id: 'h' }).option.series.some((s) => s.name === '__highlight'), false);
});

test('tone: each mark is coloured by the server\'s tone word; a word the theme does not know keeps the series\' colour', () => {
  const rows = ROWS.map((r, i) => Object.assign({}, r, { tone: ['pos', 'neg', 'sparkly'][i] }));
  const bar = R.panelOption({ type: 'bar', x: 'desk', y: y('pnl'), toneBy: 'tone' }, rows, env(), { id: 't' });
  assert.deepEqual(bar.option.series[0].data.map((d) => d.itemStyle.color), [TONES.pos, TONES.neg, '#a00001']);
  const pie = R.panelOption({ type: 'pie', x: 'desk', y: y('var'), toneBy: 'tone' }, rows, env(), { id: 't' });
  assert.deepEqual(pie.option.series[0].data.map((d) => d.itemStyle.color), [TONES.pos, TONES.neg, undefined]);
  const funnel = R.panelOption({ type: 'funnel', x: 'desk', y: y('var'), toneBy: 'tone' }, rows, env(), { id: 't' });
  assert.deepEqual(funnel.option.series[0].data.map((d) => d.itemStyle.color), [TONES.pos, TONES.neg, undefined]);
});

test('a `tone` on a chart panel colours nothing: the key of the field is toneBy', () => {
  const rows = ROWS.map((r, i) => Object.assign({}, r, { tone: ['pos', 'neg', 'sparkly'][i] }));
  const bar = R.panelOption({ type: 'bar', x: 'desk', y: y('pnl'), tone: 'tone' }, rows, env(), { id: 't' });
  assert.equal(bar.option.series[0].data.some((d) => d && d.itemStyle && d.itemStyle.color && d.itemStyle.color !== '#a00001'), false);
});

test('selected: the marks whose flag is true stay, the others fade; nothing selected fades nothing', () => {
  const rows = ROWS.map((r, i) => Object.assign({}, r, { pick: i === 1 }));
  const bar = R.panelOption({ type: 'bar', x: 'desk', y: y('pnl'), selected: 'pick' }, rows, env(), { id: 'p' });
  assert.deepEqual(bar.option.series[0].data.map((d) => d.itemStyle.opacity), [0.35, 1, 0.35]);
  const pie = R.panelOption({ type: 'pie', x: 'desk', y: y('var'), selected: 'pick' }, rows, env(), { id: 'p' });
  assert.deepEqual(pie.option.series[0].data.map((d) => d.itemStyle.opacity), [0.35, 1, 0.35]);
  const none = R.panelOption({ type: 'bar', x: 'desk', y: y('pnl'), selected: 'pick' }, ROWS.map((r) => Object.assign({}, r, { pick: false })), env(), { id: 'p' });
  assert.deepEqual(none.option.series[0].data.map((d) => d.itemStyle.opacity), [1, 1, 1]);
});

test('a masked cell stays masked: its words, never a figure', () => {
  const rows = [{ desk: 'FX', pnl: { $masked: true, reason: 'entitlement' } }, { desk: 'Rates', pnl: 2 }];
  const v = R.panelVisual({ type: 'bar', x: 'desk', y: y('pnl') }, rows, { id: 'm' });
  assert.deepEqual(v.res.meta.masked, ['pnl']);
  assert.equal(v.res.rows[0][1], null);
});

test('rows combined by the panel keep the field the server wrote per mark, and the split value', () => {
  const rows = [{ desk: 'A', ccy: 'u', n: 1, tone: 'pos', pick: true, region: 'EU', part: 1 }, { desk: 'A', ccy: 'e', n: 2, tone: 'neg', pick: false, region: 'EU', part: 2 }, { desk: 'B', ccy: 'u', n: 5, tone: 'warn', pick: false, region: 'US', part: 3 }];
  const out = V.derive(rows, { x: 'desk', split: 'region', y: [{ field: 'n', agg: 'sum' }, { field: 'part', agg: 'sum' }], carry: ['tone', 'pick'], limit: 0 });
  assert.deepEqual(out, [{ desk: 'A', region: 'EU', tone: 'pos', pick: true, n: 3, part: 3 }, { desk: 'B', region: 'US', tone: 'warn', pick: false, n: 5, part: 3 }]);
});

test('marksOf of a host panel are its own marks (the server\'s set and on)', () => {
  const p = { id: 'h', kind: 'host', data: { kind: 'x', options: { marks: [{ value: 'FX', set: { desk: 'FX' } }, { value: 'Rates' }] } } };
  assert.equal(V.marksOf(p).length, 2);
  assert.deepEqual(V.effectsOf(V.marksOf(p)[0], 'point-click'), [{ do: 'set', state: 'desk', value: 'FX' }]);
});

// ---- histogram, scatter and the heatmap without a second field: the folded second builder ----------------------------------------------------------

test('histogram: the bins are drishti-chart\'s own (equal widths, the same counts), drawn by the one builder', async () => {
  const C = await import('../../elements/drishti-chart-core/src/drishti_index.js');
  const rows = [3, 1, 4, 1, 5, 9, 2, 6, 5, 3, 5, 8, 9, 7, 9].map((v) => ({ pv: v }));
  const a = R.panelOption({ type: 'histogram', y: y('pv'), bins: 4 }, rows, env(), { id: 'h' });
  const want = C.bin(rows.map((r) => r.pv), { bins: 4 });
  assert.deepEqual(a.option.series[0].data, want.map((b) => b.count));
  assert.equal(a.option.series[0].data.reduce((p, c) => p + c, 0), rows.length);
  const served = R.panelOption({ type: 'histogram', y: y('pv') }, [{ bin: '0-5', count: 7, from: 0, to: 5 }, { bin: '5-10', count: 8, from: 5, to: 10 }], env(), { id: 'h' });
  assert.deepEqual(served.option.series[0].data, [7, 8]);                                   // the server's bins are drawn as they are
});

test('histogram: a figure the viewer may not see says so in words', () => {
  const a = R.panelOption({ type: 'histogram', y: y('pv') }, [{ pv: { masked: true, reason: 'no right' } }], env(), { id: 'h' });
  assert.ok(a.empty, JSON.stringify(a));
});

test('scatter: one point per row; `by` groups are one series each, in the order they come', () => {
  const rows = [{ v: 1, m: 5, g: 'A', n: 'a' }, { v: 2, m: 6, g: 'B', n: 'b' }, { v: 3, m: 7, g: 'A', n: 'c' }];
  const plainOne = R.panelOption({ type: 'scatter', x: 'v', y: y('m') }, rows, env(), { id: 's' });
  const r = R.reportOption({ id: 's', type: 'scatter', wells: { x: ['v'], y: ['m'], details: ['n'] } }, answer(['v', 'm', 'n'], rows.map((q) => [q.v, q.m, q.n])), env());
  assert.deepEqual(plainOne.option.series[0].data.map((d) => d.value), r.option.series[0].data.map((d) => d.value));
  const g = R.panelOption({ type: 'scatter', x: 'v', y: y('m'), by: 'g' }, rows, env(), { id: 's' });
  assert.deepEqual(g.option.series.map((s) => [s.name, s.data.map((d) => d.value)]), [['A', [[1, 5], [3, 7]]], ['B', [[2, 6]]]]);
  assert.notEqual(g.option.series[0].itemStyle.color, g.option.series[1].itemStyle.color);
  const sized = R.panelOption({ type: 'scatter', x: 'v', y: y('m', 'v') }, rows, env(), { id: 's' });
  assert.ok(sized.option.series[0].data[2].symbolSize > sized.option.series[0].data[0].symbolSize);   // the second figure is the size
});

test('heatmap without a second field: one row of cells, the figure the shade', () => {
  const a = R.panelOption({ type: 'heatmap', x: 'desk', y: y('pnl') }, ROWS, env(), { id: 'h' });
  assert.deepEqual(a.option.yAxis.data, ['']);
  assert.deepEqual(a.option.series[0].data.map((d) => d.value ? d.value : d), [[0, 0, 10], [1, 0, -4], [2, 0, 7]]);
});
