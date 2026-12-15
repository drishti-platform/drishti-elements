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
/* The looks of a ViewModel chart panel (Rachana 1.8, SPEC 2.16.7; ViewModel contract 1.8): labelDensity, labelPosition, labelStyle, valueAxis, categoryAxis, legend, tones
   and multiples of a DataChart reach the report part's format as written (the ONE option builder, panelVisual) and change what reportOption draws; a chart that writes none draws
   exactly as before them (chart-looks-before.json, drawn by the code before the looks). Colour is the theme's: tones are tone words, read through env.toneColour. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import * as R from '../../elements/drishti-chart-report/src/drishti_index.js';
import { CASES, ENV, ROWS } from './fixtures/chart_looks_cases.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const BEFORE = JSON.parse(readFileSync(join(here, 'fixtures', 'chart-looks-before.json'), 'utf8'));
const y = (...fs) => fs.map((field) => ({ field }));
const opt = (d, rows) => R.panelOption(d, rows || ROWS, ENV, { id: 'c' }).option;
const EIGHT = Array.from({ length: 8 }, (_, i) => ({ desk: 'd' + i, pnl: i + 1, var: 2 }));

test('a chart that writes none of the looks keys draws as before them', () => {
  for (const c of CASES) {
    const b = BEFORE[c.name];
    assert.equal(JSON.stringify(R.panelVisual(c.d, c.rows, { id: 'c' }).spec), b.spec, c.name + ': the visual');
    assert.equal(JSON.stringify(R.panelOption(c.d, c.rows, ENV, { id: 'c' })), b.option, c.name + ': the option');
  }
});

test('labelDensity, labelPosition, labelStyle, valueAxis, categoryAxis, legend, tones and multiples reach the format as written', () => {
  const looks = {
    labelDensity: 25, labelPosition: 'inside', labelStyle: 'name', valueAxis: { min: 0, max: 10, log: true, gridlines: false, show: false }, categoryAxis: { rotate: 45, show: true },
    legend: 'top', tones: { pnl: 'accent' }, multiples: { columns: 2, max: 4, sharedAxis: false }
  };
  Object.keys(looks).forEach((k) => {
    const v = R.panelVisual(Object.assign({ type: 'bar', x: 'desk', y: y('pnl') }, { [k]: looks[k] }), ROWS, { id: 'c' });
    assert.deepEqual(v.spec.format[k], looks[k], k);
  });
  const none = R.panelVisual({ type: 'bar', x: 'desk', y: y('pnl') }, ROWS, { id: 'c' }).spec.format;
  Object.keys(looks).forEach((k) => assert.equal(k in none, false, k + ' is not written when it is not given'));
  const o = opt({ type: 'bar', x: 'desk', y: y('pnl'), valueAxis: looks.valueAxis, categoryAxis: { rotate: 45 } });
  assert.equal(o.yAxis.min, 0);
  assert.equal(o.yAxis.max, 10);
  assert.equal(o.yAxis.type, 'log');
  assert.equal(o.yAxis.splitLine.show, false);
  assert.equal(o.yAxis.show, false);
  assert.equal(o.xAxis.axisLabel.rotate, 45);
  const dense = opt({ type: 'bar', x: 'desk', y: y('pnl'), labels: true, labelDensity: 25, labelPosition: 'inside' }, EIGHT);
  assert.equal(dense.series[0].label.formatter({ dataIndex: 1, value: 2 }), '');
  assert.equal(dense.series[0].label.formatter({ dataIndex: 4, value: 5 }), '5');
  assert.equal(dense.series[0].label.position, 'inside');
});

test('horizontal bar: valueAxis applies to the x axis', () => {
  assert.equal(opt({ type: 'bar', horizontal: true, x: 'desk', y: y('pnl'), valueAxis: { min: 0 } }).xAxis.min, 0);
});

test('tones colour a series by the figure name and a pie slice by the by value', () => {
  assert.equal(opt({ type: 'line', x: 'desk', y: y('pnl'), tones: { pnl: 'accent' } }).series[0].lineStyle.color, '#123456');
  assert.equal(opt({ type: 'pie', x: 'desk', y: y('pnl'), tones: { FX: 'neg' } }).series[0].data[0].itemStyle.color, '#654321');
  const by = opt({ type: 'bar', x: 'region', y: y('pnl'), by: 'desk', tones: { FX: 'accent', Rates: 'neg' } });
  assert.deepEqual(by.series.map((s) => s.lineStyle.color).slice(0, 2), ['#123456', '#654321']);
});

test('toneBy wins over tones for a mark; a tone word the theme does not know keeps the palette colour', () => {
  const rows = ROWS.map((r, i) => Object.assign({}, r, { tone: i === 0 ? 'neg' : null }));
  const s = opt({ type: 'bar', x: 'desk', y: y('pnl'), toneBy: 'tone', tones: { pnl: 'accent' } }, rows).series[0];
  assert.equal(s.data[0].itemStyle.color, '#654321');                       // the mark's own tone
  assert.equal(s.data[1].itemStyle.color, '#123456');                       // the figure's tone
  assert.equal(opt({ type: 'bar', x: 'desk', y: y('pnl'), tones: { pnl: 'sparkle' } }).series[0].data[0].itemStyle.color, ENV.palette[0]);
});

test('heatmap and calendar: tones under the value figure set the hue of the scale; funnel marks take their tone', () => {
  const heat = { type: 'heatmap', x: 'desk', by: 'ccy', y: y('pnl') }, cal = { type: 'calendar', x: 'day', y: y('pnl') };
  assert.equal(opt(Object.assign({ tones: { pnl: 'accent' } }, heat)).visualMap.inRange.color[1], '#123456');
  assert.equal(opt(Object.assign({ tones: { pnl: 'accent' } }, cal)).visualMap.inRange.color[1], '#123456');
  assert.equal(opt(heat).visualMap.inRange.color[1], ENV.t.link);
  assert.equal(opt({ type: 'funnel', x: 'desk', y: y('pnl'), tones: { FX: 'neg' } }).series[0].data[0].itemStyle.color, '#654321');
});

test('labelStyle on funnel and pie', () => {
  const f = opt({ type: 'funnel', x: 'desk', y: y('pnl'), labelStyle: 'percent' }).series[0].label.formatter;
  assert.ok(String(f).endsWith('%'));
  assert.equal(typeof opt({ type: 'funnel', x: 'desk', y: y('pnl') }).series[0].label.formatter, 'function');   // none written: the stage and its figure, as before
  assert.equal(typeof opt({ type: 'pie', x: 'desk', y: y('pnl'), labels: true, labelStyle: 'value' }).series[0].label.formatter, 'function');
  assert.equal(opt({ type: 'donut', x: 'desk', y: y('pnl'), labels: true, labelStyle: 'name-percent' }).series[0].label.formatter, '{b}: {d}%');
});

test('legend right, top and none on pie, donut and heatmap', () => {
  assert.equal(opt({ type: 'pie', x: 'desk', y: y('pnl'), legend: 'right' }).legend.orient, 'vertical');
  assert.equal(opt({ type: 'donut', x: 'desk', y: y('pnl'), legend: 'top' }).legend.top, 0);
  assert.equal(opt({ type: 'pie', x: 'desk', y: y('pnl'), legend: 'none' }).legend.show, false);
  assert.equal(opt({ type: 'heatmap', x: 'desk', by: 'ccy', y: y('pnl'), legend: 'none' }).visualMap.show, false);
  assert.equal(opt({ type: 'heatmap', x: 'desk', by: 'ccy', y: y('pnl'), legend: 'top' }).visualMap.top, 0);
  assert.equal(opt({ type: 'heatmap', x: 'desk', by: 'ccy', y: y('pnl') }).visualMap.show, undefined);
});

test('multiples: columns, max and sharedAxis reach the small charts', () => {
  const rows = [{ desk: 'a', pnl: 5, region: 'EU' }, { desk: 'a', pnl: -3, region: 'US' }, { desk: 'a', pnl: 9, region: 'AS' }];
  const d = { type: 'bar', x: 'desk', y: y('pnl'), split: 'region' };
  const shared = R.panelOption(Object.assign({ multiples: { columns: 1, max: 2 } }, d), rows, ENV, { id: 'c' });
  assert.equal(shared.option.grid.length, 2);                              // at most max small charts
  assert.equal(shared.multiples.cut.of, 3);
  assert.equal(shared.option.yAxis[0].max, 9);                              // shared (the default): one scale for all
  const own = R.panelOption(Object.assign({ multiples: { columns: 3, sharedAxis: false } }, d), rows, ENV, { id: 'c' });
  assert.equal(own.option.grid.length, 3);
  assert.equal(own.option.yAxis[0].max, undefined);                         // not shared: each its own
  assert.equal(parseFloat(own.option.grid[1].left) > parseFloat(own.option.grid[0].left), true);   // three columns: side by side
});

test('an old report format still draws: hex seriesColours and colour are unchanged', () => {
  const answer = { columns: [{ name: 'desk' }, { name: 'pnl' }], rows: ROWS.map((r) => [r.desk, r.pnl]), meta: {} };
  const spec = (format) => ({ id: 'v', type: 'column', wells: { axis: ['desk'], values: ['pnl'] }, format });
  assert.equal(R.reportOption(spec({ seriesColours: { pnl: '#abcdef' } }), answer, ENV).option.series[0].lineStyle.color, '#abcdef');
  assert.equal(R.reportOption(spec({ colour: '#112233' }), answer, ENV).option.series[0].data[0].itemStyle.color, '#112233');
  assert.equal(R.reportOption(spec({ seriesColours: { pnl: '#abcdef' }, tones: { pnl: 'accent' } }), answer, ENV).option.series[0].lineStyle.color, '#abcdef');   // a hex of an old report wins
});
