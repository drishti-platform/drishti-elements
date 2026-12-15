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
/* The charts of the "chart looks" test (A4b, Rachana 1.8 SPEC 2.16.7): one fixed set of ViewModel chart panels, the rows they draw, and the fake host adapter. The
   generator (gen_chart_looks_before.mjs) draws them with the code BEFORE the looks and writes chart-looks-before.json; the test draws them again and compares. */
export const T = { ink: '#111111', muted: '#777777', border: '#dddddd', surface: '#ffffff', 'surface-2': '#f4f4f4', link: '#1f5fbf', pos: '#2e8b57', neg: '#c62828', mono: 'monospace' };
export const ENV = {
  t: T, palette: ['#a00001', '#a00002', '#a00003'], fmt: (v, name, masked) => (v == null ? (masked ? '•••' : '–') : String(v)), compact: (v) => String(v), numFmt: () => null,
  label: (f) => f, toneColour: (w) => ({ accent: '#123456', neg: '#654321' })[w] || null
};
export const ROWS = [
  { desk: 'FX', pnl: 10, var: 3, region: 'EU', tone: 'neg', hl: 4, sel: true, day: '2026-01-02', lo: 1, q1: 2, med: 3, q3: 4, hi: 5, ccy: 'USD' },
  { desk: 'Rates', pnl: -4, var: 2, region: 'EU', tone: 'accent', hl: 1, sel: false, day: '2026-01-03', lo: 2, q1: 3, med: 4, q3: 5, hi: 6, ccy: 'EUR' },
  { desk: 'Credit', pnl: 7, var: 5, region: 'US', tone: 'neg', hl: 2, sel: false, day: '2026-01-04', lo: 3, q1: 4, med: 5, q3: 6, hi: 7, ccy: 'USD' },
  { desk: 'Equity', pnl: 3, var: 1, region: 'US', tone: 'accent', hl: 3, sel: true, day: '2026-01-05', lo: 1, q1: 3, med: 4, q3: 5, hi: 9, ccy: 'EUR' }
];
const y = (...fs) => fs.map((field) => ({ field }));
export const CASES = [
  ['bar lying down', { type: 'bar', horizontal: true, x: 'desk', y: y('pnl') }],
  ['column', { type: 'bar', x: 'desk', y: y('pnl', 'var'), labels: true }],
  ['line', { type: 'line', x: 'desk', y: y('pnl'), smooth: true }],
  ['area', { type: 'area', x: 'desk', y: y('pnl') }],
  ['combo', { type: 'combo', x: 'desk', y: y('pnl'), secondary: y('var') }],
  ['pie', { type: 'pie', x: 'desk', y: y('pnl'), labels: true }],
  ['donut', { type: 'donut', x: 'desk', y: y('var') }],
  ['heatmap', { type: 'heatmap', x: 'desk', by: 'ccy', y: y('pnl') }],
  ['funnel', { type: 'funnel', x: 'desk', y: y('pnl') }],
  ['box', { type: 'box', x: 'desk', y: y('lo', 'q1', 'med', 'q3', 'hi') }],
  ['calendar', { type: 'calendar', x: 'day', y: y('pnl') }],
  ['histogram', { type: 'histogram', y: y('pnl'), bins: 4 }],
  ['scatter', { type: 'scatter', x: 'pnl', y: y('var') }],
  ['split', { type: 'bar', x: 'desk', y: y('pnl'), split: 'region' }],
  ['highlight', { type: 'bar', x: 'desk', y: y('pnl'), highlight: 'hl' }],
  ['toneBy', { type: 'bar', x: 'desk', y: y('pnl'), toneBy: 'tone' }],
  ['toneBy on a pie', { type: 'pie', x: 'desk', y: y('pnl'), toneBy: 'tone' }],
  ['selected', { type: 'bar', x: 'desk', y: y('pnl'), selected: 'sel' }],
  ['stacked by', { type: 'bar', x: 'region', y: y('pnl'), by: 'desk', stack: 'sum' }]
].map(([name, d]) => ({ name, d, rows: ROWS }));
