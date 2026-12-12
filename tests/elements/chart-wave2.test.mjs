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
/* drishti-graph, wave 2 (lane G) without a page: edge types and status words (look, legend, tables, SVG). */
/* drishti-chart, wave 2 (lane G) without a page: interval marks (bounds from the row, one-sided, never summed, worded in the tooltip and the table). */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C_0 from '../../elements/drishti-chart-core/src/drishti_index.js';
import * as C_1 from '../../elements/drishti-chart-kinds/src/drishti_index.js';
import * as C_2 from '../../elements/drishti-chart-maps/src/drishti_index.js';
import * as C_3 from '../../elements/drishti-chart-panels/src/drishti_index.js';
import * as C_4 from '../../elements/drishti-chart-vega/src/drishti_index.js';
import * as C_5 from '../../elements/drishti-maps/src/drishti_index.js';
const C = { ...C_0, ...C_1, ...C_2, ...C_3, ...C_4, ...C_5 };

const th = C.chartTheme({ theme: 'terminal' });
const env = { theme: th, fmt: C.formatterFor('pct'), xfmt: C.formatterFor() };
const build = (spec) => { const s = C.normalizeSpec(spec); return C.kindOf(s.kind).build(s, C.rowsOf(s.data), env); };
const rows = [{ d: 'A', v: 0.008, lo: 0.001, hi: 0.021 }, { d: 'B', v: 0.012, lo: 0.004, hi: 0.03 }, { d: 'C', v: 0.01, lo: 0.002, hi: 0.02 }];

test('G5 one-sided high: a stem and cap upward only, no low coordinate, one extra table column, the words "(≤ 2.1%)"', () => {
  const b = build({ kind: 'bar', x: { field: 'd' }, data: { rows }, series: [{ field: 'v', interval: { high: 'hi' } }] });
  const [bars, bounds] = b.option.series;
  assert.equal(bounds.type, 'custom'); assert.equal(bounds.helper, true); assert.equal(bounds.silent, true);
  assert.deepEqual(bounds.bounds, ['high']); assert.ok(bounds.data.every((x) => x.value.length === 3));
  assert.equal(b.table.columns.length, 3); assert.equal(b.table.columns[2].header, 'v high');
  assert.deepEqual(b.table.rows.map((r) => r[2]), [0.021, 0.03, 0.02]);
  assert.equal(bars.tooltip.valueFormatter(0.008, 0), C.formatterFor('pct')(0.008) + ' (≤ ' + C.formatterFor('pct')(0.021) + ')');
  assert.match(b.summary, /with bounds/); assert.equal(b.legend.length, 1);
});

test('G5 both bounds and a label: "(95% a to b)", low and high columns, low and high in the table', () => {
  const b = build({ kind: 'line', x: { field: 'd' }, data: { rows }, series: [{ field: 'v', interval: { low: 'lo', high: 'hi', label: '95%' } }] });
  const f = C.formatterFor('pct');
  assert.equal(b.option.series[0].tooltip.valueFormatter(0.012, 1), f(0.012) + ' (95% ' + f(0.004) + ' to ' + f(0.03) + ')');
  assert.deepEqual(b.table.columns.map((c) => c.header), ['d', 'v', 'v low', 'v high']);
  assert.equal(C.boundsText('x', { low: 1, high: null }, String), 'x (≥ 1)');
});

test('G5 a point that folded several rows has no interval (a bound is never summed); a stacked series has none and the notes say so', () => {
  const folded = rows.concat([{ d: 'A', v: 0.002, lo: 0, hi: 0.5 }]);
  const b = build({ kind: 'bar', x: { field: 'd' }, data: { rows: folded }, series: [{ field: 'v', interval: { high: 'hi' } }] });
  assert.deepEqual(b.option.series[1].data.map((x) => x.value[2]), [null, 0.03, 0.02]);
  assert.equal(b.table.rows[0][2], null);
  const st = build({ kind: 'bar', stack: true, x: { field: 'd' }, data: { rows }, series: [{ field: 'v', interval: { high: 'hi' } }] });
  assert.equal(st.option.series.length, 1); assert.match(st.notes[0], /not drawn on a stacked chart/);
  assert.throws(() => C.normalizeSpec({ kind: 'bar', x: { field: 'd' }, data: { rows }, series: [{ field: 'v', interval: {} }] }), /interval/);
});

test('G5 the bar\'s custom series draws the stem and the cap with its own renderItem (horizontal swaps the axes)', () => {
  for (const horizontal of [false, true]) {
    const b = build({ kind: 'bar', orient: horizontal ? 'horizontal' : 'vertical', x: { field: 'd' }, data: { rows }, series: [{ field: 'v', interval: { high: 'hi' } }] });
    const s = b.option.series[1], seen = [];
    const api = { value: (i) => s.data[0].value[i], coord: (p) => { seen.push(p); return horizontal ? [p[0] * 100, p[1] * 10] : [p[0] * 10, p[1] * 100]; } };
    const out = s.renderItem({}, api);
    assert.equal(out.children.length, 2);
    assert.deepEqual(seen[0], horizontal ? [0.008, 0] : [0, 0.008]); assert.deepEqual(seen[1], horizontal ? [0.021, 0] : [0, 0.021]);
  }
});
