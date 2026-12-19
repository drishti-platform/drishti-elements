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
/* One chart path (E5-2) and the field parameter's swap, under Node.
   1. Every DataChart type of the schema is drawn by drishti-chart's report part (reportOption) and by nothing else: the type list, the maker's draw call and the
      kinds' sources are read, so a second drawer of a ViewModel chart fails here.
   2. The kinds drawn by BOTH the report part and the panel charts (PanelCharts, the console's panel kinds) are a SHRINK-ONLY list: a kind may leave it, never join it.
      A kind only PanelCharts draws (candlestick with its volume, graph, surface) is one drawer already.
   3. A field parameter chooses WHICH field a visual draws: the server writes the chosen field into the panel's data, so the same drawer gives the same picture
      for each choice, and the visual of one choice holds no trace of another's field. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as R from '../../elements/drishti-chart-report/src/drishti_index.js';
import * as P from '../../elements/drishti-chart-panels/src/drishti_index.js';

const SCHEMA = JSON.parse(readFileSync(new URL('../../elements/drishti-views-spec/spec/drishti_viewmodel.schema.json', import.meta.url), 'utf8'));
const src = (p) => readFileSync(new URL('../../elements/' + p, import.meta.url), 'utf8');
/** The source of the file of a library whose name ends so (found in the library's folder, so no file's path is named here). */
const part = (library, ending) => src(library + '/src/' + readdirSync(new URL('../../elements/' + library + '/src/', import.meta.url)).find((f) => f.endsWith(ending)));

/** The kinds two drawers still draw (the report part and PanelCharts): shrink-only; the console's pages parity-test PanelCharts point for point. */
const TWO_DRAWERS = ['area', 'histogram', 'line', 'map', 'scatter', 'treemap', 'waterfall'];

test('every DataChart type of the schema is drawn by the report part, and the maker calls nothing else', () => {
  const types = SCHEMA.$defs.DataChart.properties.type.enum;
  assert.ok(types.length >= 12);
  types.forEach((t) => assert.ok(R.PANEL_REPORT_TYPES.includes(t), t + ' is a DataChart type the report part must draw'));
  types.forEach((t) => assert.equal(R.viaReport({ type: t, x: 'a', y: [{ field: 'b' }] }), true, t));
  const maker = part('drishti-views-makers', 'chartpanel.js');
  assert.match(maker, /R\.drawPanel\(/);                                    // the one draw call
  assert.doesNotMatch(maker, /PanelCharts|panelOption\(|chart-panels/);        // never the console's panel charts
  const kinds = part('drishti-views-kinds', 'datakinds.js');
  assert.doesNotMatch(kinds, /echarts\.init|setOption\(|PanelCharts/);        // a chart panel draws no chart of its own
});

test('the kinds two drawers draw are a shrink-only list; a kind only PanelCharts draws is one drawer already', () => {
  const both = P.PANEL_KINDS.filter((k) => R.REPORT_CHART_KINDS.includes(k) && !P.VIA_REPORT.includes(k)).sort();      // a kind of VIA_REPORT has no builder of PanelCharts' own
  P.VIA_REPORT.forEach((k) => {
    assert.ok(R.REPORT_CHART_KINDS.includes(k) && P.PANEL_KINDS.includes(k), k + ' is a panel kind the report part draws');
    assert.throws(() => P.panelOption(k, {}, {}), /no panel chart/, k + ' has no second option builder');
  });
  both.forEach((k) => assert.ok(TWO_DRAWERS.includes(k), k + ' is drawn twice and is not on the list: one chart path, one drawer per kind'));
  const only = P.PANEL_KINDS.filter((k) => !R.REPORT_CHART_KINDS.includes(k)).sort();
  assert.deepEqual(only, ['candlestick', 'graph', 'surface']);
  assert.ok(R.REPORT_CHART_KINDS.includes('funnel'), 'funnel is the report part\'s alone (absorbed)');
  assert.ok(!P.PANEL_KINDS.includes('funnel'));
});

test('the files of the views libraries import the report part, not a second option builder', () => {
  const dir = new URL('../../elements/', import.meta.url);
  const bad = [];
  readdirSync(dir).filter((d) => d.startsWith('drishti-views-')).forEach((d) => {
    readdirSync(new URL(d + '/src/', dir)).filter((f) => f.endsWith('.js')).forEach((f) => {
      if (/panelOption\s*\(/.test(src(d + '/src/' + f))) { bad.push(d + '/' + f); }
    });
  });
  assert.deepEqual(bad, []);                                                  // PanelCharts' own entry lives in drishti-chart-panels, not in a views file
});

test('a field parameter\'s choice is one field of the panel\'s data: each choice is drawn by the same builder and holds no trace of another', () => {
  const rows = [{ desk: 'FX', region: 'EU', pnl: 10, var: 3 }, { desk: 'Rates', region: 'EU', pnl: -4, var: 2 }, { desk: 'Credit', region: 'US', pnl: 7, var: 5 }];
  const seen = {};
  [['desk', 'pnl'], ['desk', 'var'], ['region', 'pnl']].forEach(([x, y]) => {
    const v = R.panelVisual({ type: 'bar', x, y: [{ field: y }] }, rows, { id: 'c' });
    seen[x + '/' + y] = v;
    assert.deepEqual(v.res.columns.map((c) => c.name), [x, y]);                 // the chosen fields and no other
    assert.deepEqual(v.spec.wells.axis, [x]);
    assert.deepEqual(v.spec.wells.values, [y]);
  });
  assert.deepEqual(seen['desk/var'].res.rows.map((r) => r[1]), [3, 2, 5]);
  assert.deepEqual(seen['region/pnl'].res.rows.map((r) => r[0]), ['EU', 'EU', 'US']);
});

test('the server\'s labels and smooth words reach the chart spec; a chart that writes neither keeps its spec as before', () => {
  const rows = [{ m: 'a', v: 1 }, { m: 'b', v: 2 }];
  const f = (d) => R.panelVisual(Object.assign({ type: 'line', x: 'm', y: [{ field: 'v' }] }, d), rows, { id: 'c' }).spec.format;
  assert.equal(f({ labels: true, smooth: true }).labels, true);
  assert.equal(f({ labels: true, smooth: true }).smooth, true);
  assert.equal(f({}).labels, undefined);
  assert.equal(f({}).smooth, undefined);
});
