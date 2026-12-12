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
/* The host kind `report` under Node (contract 1.5): a report visual drawn from the server's answer by drishti-chart's report part. For each kind of
   chart the report grammar has, the kind hands the SAME answer to the report part as the old report page did, so the series, bins and marks are the server's
   figures and nothing the painter added; a click on a mark fires point-click on the mark whose value it names, a brush is a select event, a failed library is
   words. The drawn picture is the browser tests'. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDoc } from '../support/fake_dom.mjs';
import * as C_0 from '../../elements/drishti-chart-core/src/drishti_index.js';
import * as C_1 from '../../elements/drishti-chart-kinds/src/drishti_index.js';
import * as C_2 from '../../elements/drishti-chart-maps/src/drishti_index.js';
import * as C_3 from '../../elements/drishti-chart-panels/src/drishti_index.js';
import * as C_4 from '../../elements/drishti-chart-vega/src/drishti_index.js';
import * as C_5 from '../../elements/drishti-maps/src/drishti_index.js';
const C = { ...C_0, ...C_1, ...C_2, ...C_3, ...C_4, ...C_5 };
import * as R from '../../elements/drishti-chart-report/src/drishti_index.js';
import * as V from '../../elements/drishti-views-core/src/drishti_index.js';
import * as B from '../support/report_bridge.mjs';

const DESKS = { columns: [{ name: 'desk' }, { name: 'pnl' }, { name: 'var' }], rows: [['FX', 10, 3], ['Rates', -4, 2], ['Credit', 7, 5]], meta: {} };
const SPECS = {
  column: { type: 'column', wells: { axis: ['desk'], values: ['pnl', 'var'] } },
  bar: { type: 'bar', wells: { axis: ['desk'], values: ['pnl'] } },
  line: { type: 'line', wells: { axis: ['desk'], values: ['pnl'] } },
  area: { type: 'area', wells: { axis: ['desk'], values: ['pnl'] } },
  combo: { type: 'combo', wells: { axis: ['desk'], values: ['pnl'], secondary: ['var'] } },
  pie: { type: 'pie', wells: { axis: ['desk'], values: ['pnl'] } },
  donut: { type: 'donut', wells: { axis: ['desk'], values: ['var'] } },
  funnel: { type: 'funnel', wells: { axis: ['desk'], values: ['var'] } },
  waterfall: { type: 'waterfall', wells: { axis: ['desk'], values: ['pnl'] } },
  treemap: { type: 'treemap', wells: { axis: ['desk'], values: ['var'] } },
  scatter: { type: 'scatter', wells: { details: ['desk'], x: ['pnl'], y: ['var'] } },
  bubble: { type: 'bubble', wells: { details: ['desk'], x: ['pnl'], y: ['var'], size: ['var'] } },
  gauge: { type: 'gauge', wells: { values: ['pnl'] } }
};
const HIST = { columns: [{ name: 'bin_lo' }, { name: 'bin_hi' }, { name: 'n' }], rows: [[0, 5, 2], [5, 10, 4]], meta: {} };
const HEAT = { columns: [{ name: 'desk' }, { name: 'ccy' }, { name: 'pnl' }], rows: [['FX', 'USD', 1], ['FX', 'EUR', 2], ['Rates', 'USD', 3]], meta: {} };

function stage(extra) {
  const doc = makeDoc(), body = doc.createElement('div'), fired = [], emitted = [], drawn = [];
  const real = { drawReport(host, spec, answer, env) { const b = R.reportOption(spec, answer, env); drawn.push({ spec, answer, env, built: b }); return { dispose() { drawn.disposed = true; } }; } };
  const ctx = Object.assign({ doc, root: null, density: 'compact', messages: {}, library: (n) => Promise.resolve(n === 'drishti-chart-core' ? C : real), charts: () => Promise.resolve({}),
    fire: (id, trigger, mark) => { fired.push([id, trigger, mark]); }, emit: (n, d) => { emitted.push([n, d]); } }, extra || {});
  return { doc, body, ctx, fired, emitted, drawn };
}
const panel = (options) => ({ id: 'p1', kind: 'host', title: 'T', data: { kind: 'rupaka.report', options, alt: 'a chart' } });
const settle = () => new Promise((r) => setTimeout(r, 0));
const values = (s) => s.data.map((d) => (d && typeof d === 'object' && 'value' in d ? d.value : d));

test('report is not a published kind: it is the host bridge rupaka.report, registered by the host', () => {
  assert.ok(!V.kindOf('report'));
});

for (const [name, spec] of Object.entries(SPECS)) {
  test('report kind ' + name + ': the report part gets the server answer unchanged and builds the same option the old page built', async () => {
    const s = stage();
    const o = { visual: Object.assign({ id: 'v' }, spec), answer: DESKS };
    const inst = B.paintReport(s.body, panel(o), s.ctx);
    await settle();
    assert.equal(s.drawn.length, 1);
    assert.equal(s.drawn[0].answer, DESKS);
    const direct = R.reportOption(Object.assign({ id: 'v' }, spec), DESKS, s.drawn[0].env);
    assert.deepEqual(JSON.parse(JSON.stringify(s.drawn[0].built.option.series || [])), JSON.parse(JSON.stringify(direct.option.series || [])));
    if (direct.option.series && direct.option.series[0] && Array.isArray(direct.option.series[0].data) && name === 'column') {
      assert.deepEqual(s.drawn[0].built.option.series.map((x) => [x.name, values(x)]), [['pnl', [10, -4, 7]], ['var', [3, 2, 5]]]);
    }
    inst.dispose();
  });
}

test('report kind histogram (server bins) and heatmap draw from the answer; a masked answer column stays masked', async () => {
  for (const [spec, answer] of [[{ id: 'h', type: 'histogram', wells: { axis: ['bin_lo'], values: ['n'] } }, HIST], [{ id: 'm', type: 'heatmap', wells: { axis: ['desk'], legend: ['ccy'], values: ['pnl'] } }, HEAT]]) {
    const s = stage();
    B.paintReport(s.body, panel({ visual: spec, answer }), s.ctx);
    await settle();
    assert.equal(s.drawn.length, 1);
    assert.equal(s.drawn[0].answer.rows.length, answer.rows.length);
  }
  const s = stage();
  const masked = Object.assign({}, DESKS, { meta: { masked: ['pnl'] } });
  B.paintReport(s.body, panel({ visual: Object.assign({ id: 'v' }, SPECS.column), answer: masked }), s.ctx);
  await settle();
  assert.deepEqual(s.drawn[0].answer.meta.masked, ['pnl']);
});

test('report kind box (the server\'s five figures) draws the answer\'s own min, quartiles, median and max', async () => {
  const s = stage();
  const answer = { columns: ['desk', 'min', 'q1', 'median', 'q3', 'max', 'count', 'outliers'].map((name) => ({ name })), rows: [['FX', 1, 2, 3, 4, 5, 9, '12, 14']], meta: {} };
  B.paintReport(s.body, panel({ visual: { id: 'b', type: 'box', wells: { axis: ['desk'], values: ['pnl'] } }, answer }), s.ctx);
  await settle();
  assert.equal(s.drawn.length, 1);
  assert.ok(s.drawn[0].built && s.drawn[0].built.option.series.length > 0);
  assert.deepEqual(s.drawn[0].answer.rows[0].slice(1, 6), [1, 2, 3, 4, 5]);
});

test('report kind calendar is drishti-chart\'s Chart over the answer rows (date, figure) and a day click is the mark', async () => {
  const made = [];
  class FakeChart { constructor(box, spec, o) { made.push({ spec, rows: o.rows }); this.h = {}; } on(n, f) { this.h[n] = f; made.at(-1).fire = f; } destroy() { made.at(-1).gone = true; } }
  const s = stage({ library: (n) => Promise.resolve(n === 'drishti-chart-core' ? Object.assign({}, C, { Chart: FakeChart }) : { drawReport() { throw new Error('not the report part'); } }) });
  const answer = { columns: [{ name: 'day' }, { name: 'pnl' }], rows: [['2026-12-01', 5], ['2026-12-02', -1]], meta: {} };
  const inst = B.paintReport(s.body, panel({ visual: { id: 'c', type: 'calendar', wells: { axis: ['day'], values: ['pnl'] } }, answer, marks: [{ value: '2026-12-02', set: { day: '2026-12-02' } }] }), s.ctx);
  await settle();
  assert.deepEqual(made[0].rows, [{ day: '2026-12-01', pnl: 5 }, { day: '2026-12-02', pnl: -1 }]);
  assert.equal(made[0].spec.kind, 'calendar');
  made[0].fire({ category: '2026-12-02' });
  assert.deepEqual(s.fired, [['p1', 'point-click', 0]]);
  inst.dispose();
  assert.equal(made[0].gone, true);
});

test('a mark click fires point-click on the server mark with that value and emits point; a brush emits select; an unknown mark fires nothing', async () => {
  const s = stage();
  const o = { visual: Object.assign({ id: 'v' }, SPECS.column), answer: DESKS, marks: [{ value: 'FX', set: { desk: 'FX' } }, { value: 'Rates' }] };
  B.paintReport(s.body, panel(o), s.ctx);
  await settle();
  const env = s.drawn[0].env;
  env.onMark({ visual: 'v', field: 'desk', value: 'Rates', label: 'Rates' });
  env.onMark({ visual: 'v', field: 'desk', value: 'Nowhere', label: 'x' });
  env.onBrush({ visual: 'v', field: 'desk', values: ['FX', 'Rates'], range: false });
  assert.deepEqual(s.fired, [['p1', 'point-click', 1]]);
  assert.deepEqual(s.emitted.map((e) => e[0]), ['point', 'point', 'select']);
  assert.equal(s.emitted[0][1].value, 'Rates');
});

test('the selection and the formats ride the options: env.selected, env.numFmt; the first draw is not an update, the next one is', async () => {
  const s = stage();
  const o = { visual: Object.assign({ id: 'v' }, SPECS.column), answer: DESKS, selected: { visual: 'v', values: ['FX'] }, formats: { pnl: 'pct' } };
  const inst = B.paintReport(s.body, panel(o), s.ctx);
  await settle();
  assert.deepEqual(s.drawn[0].env.selected, { visual: 'v', values: ['FX'] });
  assert.equal(s.drawn[0].env.numFmt('pnl'), 'pct');
  assert.equal(s.drawn[0].env.update, false);
  await inst.update(panel(Object.assign({}, o, { answer: Object.assign({}, DESKS, { rows: DESKS.rows.slice(0, 2) }) })));
  assert.equal(s.drawn.length, 2);
  assert.equal(s.drawn[1].env.update, true);
  assert.equal(s.drawn[1].answer.rows.length, 2);
});

test('no answer, or a library that does not load, is said in words and never a blank panel', async () => {
  const a = stage();
  B.paintReport(a.body, panel({ visual: { id: 'v', type: 'column' } }), a.ctx);
  await settle();
  assert.ok(a.body.textContent.length > 0);
  const b = stage({ library: () => Promise.reject(new Error('offline')) });
  B.paintReport(b.body, panel({ visual: Object.assign({ id: 'v' }, SPECS.column), answer: DESKS }), b.ctx);
  await settle();
  assert.match(b.body.textContent, /offline/);
  assert.equal(b.emitted[0][1].code, 'view.report');
});

test('a host panel with marks has them in marksOf, so a click fire finds its effects', () => {
  const p = panel({ marks: [{ value: 'FX', set: { desk: 'FX' } }, { value: 'Rates' }] });
  assert.equal(V.marksOf(p).length, 2);
  assert.deepEqual(V.effectsOf(V.marksOf(p)[0], 'point-click'), [{ do: 'set', state: 'desk', value: 'FX' }]);
});
