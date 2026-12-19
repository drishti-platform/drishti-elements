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
/* The panel charts of the console (line, area, waterfall, histogram, scatter, donut, treemap) as the server writes their data: one or two cases each, shared by the
   generator of panel-kinds-before.json (what the old option builders drew) and by the test that the one path (the report part) draws the same figures. */
export const TOK = { ink: '#111111', muted: '#666666', faint: '#999999', border: '#cccccc', link: '#0b5cad', accent: '#b8860b', neg: '#c0392b', pos: '#1e8449',
  ok: '#27ae60', warn: '#e67e22', bad: '#a93226', surface: '#ffffff', 'bg-2': '#f4f4f4', mono: 'monospace' };
export const SIZE = { width: 640, height: 300 };

export const CASES = [
  { name: 'donut', kind: 'donut', data: { shape: 'donut', total: '9.0m', bars: [
    { label: 'Rates', value: 4.5e6, text: '4.5m', ev: 'e1' }, { label: 'FX', value: -3e6, text: '−3.0m', ev: 'e2', link: { kind: 'book', id: 'FX1' } }, { label: 'Credit', value: 1.5e6, text: '1.5m', ev: 'e3' }] } },
  { name: 'donut empty', kind: 'donut', data: {} },
  { name: 'treemap grouped', kind: 'treemap', data: { cells: [
    { label: 'A1', group: 'Rates', value: 5, text: '5', ev: 'c1' }, { label: 'A2', group: 'Rates', value: 3, text: '3', ev: 'c2' }, { label: 'B1', group: 'FX', value: 4, text: '4', tone: 'pos', ev: 'c3' }] } },
  { name: 'treemap flat', kind: 'treemap', data: { cells: [{ label: 'X', value: 2, text: '2' }, { label: 'Y', value: 6, text: '6', tone: 'neg' }] } },
  { name: 'scatter groups', kind: 'scatter', data: { points: [
    { x: 1, y: 2, size: 4, xText: '1', yText: '2', group: 'g1', label: 'one', ev: 'p1', link: { kind: 'book', id: 'B1' } }, { x: 2, y: 1, size: 9, xText: '2', yText: '1', label: 'two', group: 'g2', ev: 'p2' }],
    groups: ['g1', 'g2'], xLabel: 'X', yLabel: 'Y', sized: true, more: 7 } },
  { name: 'scatter plain', kind: 'scatter', data: { points: [{ x: 1486851, y: 37, xText: '1.5m', yText: '37', label: 'RATES-A' }, { x: -4871775, y: 43, xText: '−4.9m', yText: '43', label: 'RATES-B' }],
    groups: [], xLabel: 'MTM (USD)', yLabel: 'Trades', sized: false, more: 0 } },
  { name: 'histogram markers', kind: 'histogram', data: { bins: [{ from: 0, to: 1, count: 3, label: '0 to 1' }, { from: 1, to: 2, count: 1, label: '1 to 2' }, { from: 2, to: 3, count: 6, label: '2 to 3' }],
    markers: [{ label: 'VaR', value: 0.5, text: '0.5', tone: 'neg' }, { value: 1.5, text: '1.5' }], count: 10, dropped: 2, unit: 'm' } },
  { name: 'waterfall', kind: 'waterfall', data: { unit: 'USD', steps: [
    { label: 'Open', value: 100, from: 0, to: 100, text: '+100', tone: 'ok', total: false, ev: 's1' }, { label: 'Move', value: -30, from: 100, to: 70, text: '−30', tone: 'bad', total: false, ev: 's2' },
    { label: 'Carry', value: 5, from: 70, to: 75, text: '+5', total: false }, { label: 'Close', value: 75, from: 0, to: 75, text: '75', total: true }] } },
  { name: 'line', kind: 'line', data: { x: ['1M', '3M', '1Y', '5Y'], series: [{ label: 'SOFR', values: [3.9, null, 3.7, 3.6], tone: 'link', ev: ['a', 'b', 'c', 'd'] },
    { label: 'Old', values: [4.0, 3.9, 3.8, 'x'], tone: 'accent', mark: 'point' }], mark: '5Y', markText: '5Y point 3.60%', unit: '%', step: true, limit: 3.95, limitLabel: 'cap' } },
  { name: 'area right axis', kind: 'area', data: { x: ['a', 'b', 'c'], series: [{ label: 'EE', values: [1, 2, 3], tone: 'link' }, { label: 'Rate', values: [10, 20, 15], tone: 'accent', axis: 'right', mark: 'bar' }], limit: 2.5 } }
];
