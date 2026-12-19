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
/* One chart path (A9a): a console panel kind is drawn by drishti-chart's report part (reportOption) from the visual its adapter writes (panelVisualOf), and by
   nothing else. For each kind the figures the OLD option builder drew (panel-kinds-before.json, written by gen_panel_kinds_before.mjs before the builder went) are
   found again in the option the report part draws, and a click on a mark gives the point it gave. A style may shift; a figure, a label or a click may not. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as R from '../../elements/drishti-chart-report/src/drishti_index.js';
import * as P from '../../elements/drishti-chart-panels/src/drishti_index.js';
import { CASES, TOK } from './fixtures/panel_kinds_cases.mjs';

const BEFORE = JSON.parse(readFileSync(new URL('./fixtures/panel-kinds-before.json', import.meta.url), 'utf8'));
const plain = (x) => JSON.parse(JSON.stringify(x));
const caseOf = (name) => CASES.find((c) => c.name === name);
const env = () => P.panelReportEnv(TOK, { width: 640, height: 300 });
/** What the report part draws for a case: {v: the visual, built: the option and marks}. */
const drawn = (name) => { const c = caseOf(name), v = P.panelVisualOf(c.kind, c.data, env()), built = R.reportOption(v.spec, v.res, env()); return { c, v, built }; };
/** The text of a tooltip the option's formatter writes for one mark. */
const tipOf = (opt, p) => String(opt.tooltip.formatter(p));
/** The point a click on the first mark gives (the draw's own mapping). */
const clickOf = (v, i) => { const m = v.evs[i] || {}; return m.ev !== undefined ? Object.assign({ ev: m.ev }, m.series !== undefined ? { series: m.series } : {}, m.set ? { set: m.set } : {}) : null; };

/** What the old histogram option held, as the report part draws it: a bar starts at its `from` (the axis names it, compact), the tooltip says the band, the marker is a line at a fraction of the bins' category axis. */
const histogramBefore = (b) => ({ bins: b.bins.map((x) => ({ from: P.panelCompact(x.from), count: x.count, label: x.label })), markers: b.markers });
const lineFacts = ({ built, v }) => {
  const o = built.option, step = (s) => s.step || null;
  return { x: o.xAxis.data, series: o.series.map((s) => ({ name: s.name, type: s.type, values: s.data.map((d) => (d && typeof d === 'object' ? d.value : d)), area: !!s.areaStyle, axis: s.yAxisIndex || 0, step: step(s),
    limit: s.markLine ? s.markLine.data[0].yAxis : null, point: s.markPoint ? s.markPoint.data[0].coord : null })) };
};
const FACTS = {
  line: lineFacts, area: lineFacts,
  waterfall: ({ built }) => {
    const o = built.option;
    return o.series[0].data.map((d, i) => { const tip = o.tooltip.formatter({ value: d }).split('\n')[1].replace(/^(Change|Total) /, ''), total = /^Total /.test(o.tooltip.formatter({ value: d }).split('\n')[1]);
      return { label: o.xAxis.data[i], from: d[1], to: d[2], text: tip, total }; });
  },
  histogram: ({ built, v }) => {
    const o = built.option, rows = v.res.rows, k = (i) => rows[Math.min(rows.length - 1, Math.max(0, Math.floor(i + 0.5)))], at = (i) => k(i)[2] + (i + 0.5 - Math.floor(i + 0.5 + 1e-9)) * (k(i)[3] - k(i)[2]);
    return { bins: o.xAxis.data.map((from, i) => ({ from, count: o.series[0].data[i], label: o.tooltip.formatter({ dataIndex: i, value: 0 }).split('\n')[0] })),
      markers: (o.series[0].markLine || { data: [] }).data.map((m) => ({ value: Math.round(at(m.xAxis) * 1e6) / 1e6, text: m.label.formatter })) };
  },
  scatter: ({ built, v }) => {
    const o = built.option, pts = [], sized = v.spec.type === 'bubble', top = Math.max(1, ...v.res.rows.map((r) => r[2]));      // a bubble's size is its symbol: 8 + 28 * sqrt(size / largest)
    o.series.forEach((s) => s.data.forEach((d, i) => pts.push({ x: d.value[0], y: d.value[1], size: sized ? Math.round(top * ((d.symbolSize - 8) / 28) ** 2) : null, label: d.name, group: o.series.length > 1 ? s.name : null, xText: d.tx[0], yText: d.tx[1], _n: d.name })));
    return { x: o.xAxis.name, y: o.yAxis.name.trim(), points: pts.map(({ _n, ...q }) => q) };
  },
  treemap: ({ built }) => {
    const o = built.option, out = [];
    o.series[0].data.forEach((n) => (n.children ? n.children.map((c) => [n.name, c]) : [[null, n]]).forEach(([g, c]) => out.push({ label: c.name, group: g, value: c.value,
      text: String(o.tooltip.formatter({ name: c.name, value: c.value })).split(': ')[1], tone: c.itemStyle ? 1 : 0 })));
    return out;
  },
  donut: ({ built }) => {
    const o = built.option, s = o.series[0];
    return { total: o.title.text, slices: s.data.map((d, i) => ({ label: d.name, value: d.value, text: tipOf(o, { name: d.name, value: d.value, dataIndex: i, percent: 0 }).split(': ')[1].replace(/ \(\d+%\)$/, '') })) };
  }
};

for (const name of Object.keys(BEFORE)) {
  const c = caseOf(name);
  if (!FACTS[c.kind]) { continue; }
  test(c.kind + ' (' + name + '): the report part draws the same figures and labels as the old panel option', () => {
    const d = drawn(name);
    assert.ok(d.built && d.built.option, 'the report part draws it');
    assert.deepEqual(plain(FACTS[c.kind](d)), c.kind === 'histogram' ? histogramBefore(BEFORE[name].facts) : BEFORE[name].facts);
  });
  test(c.kind + ' (' + name + '): a click on the first mark gives the same point as before', () => {
    const d = drawn(name);
    assert.deepEqual(clickOf(d.v, 0), BEFORE[name].point);
  });
}

test('a host without the report hook: the chart says so in words', async () => {
  const made = [];
  const el = { id: 'a', __drishti: { kind: 'donut', data: caseOf('donut').data }, clientWidth: 600, clientHeight: 280, className: 'chart', textContent: '', attrs: { 'data-r-chart': 'donut' },
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }, removeAttribute(k) { delete this.attrs[k]; }, setAttribute() {}, closest: () => null };
  const engine = { getInstanceByDom: () => null, init: () => { made.push(1); return {}; } };
  const win = { ResizeObserver: null, requestAnimationFrame: (f) => f(), document: { body: {} } };
  const root = { ownerDocument: { defaultView: win }, querySelectorAll: () => [el], querySelector: () => null, host: null, firstElementChild: null, addEventListener() {}, removeEventListener() {} };
  const pc = new P.PanelCharts(root, { engine: () => Promise.resolve(engine), tokensFrom: () => ({ ownerDocument: { defaultView: { getComputedStyle: () => ({ getPropertyValue: () => '' }) } } }) });
  await pc.draw();
  assert.equal(el.textContent, 'The chart did not load');
  assert.equal(made.length, 0);
});

test('PanelCharts draws a moved kind through the report hook; a click names the panel\'s mark (ev, set, link, its place in the panel)', async () => {
  const clicks = {}, set = [];
  const engine = { getInstanceByDom: (el) => el.__inst || null,
    init: (el) => { const inst = { setOption(o) { set.push(o); }, on(n, fn) { clicks[el.id] = fn; }, isDisposed: () => false, dispose() {}, resize() {} }; el.__inst = inst; return inst; } };
  const box = (id, kind, data) => ({ id, __drishti: { kind, data }, clientWidth: 600, clientHeight: 280, className: 'chart', textContent: '', attrs: { 'data-r-chart': kind },
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }, removeAttribute(k) { delete this.attrs[k]; }, setAttribute() {}, closest: () => null });
  const els = [box('s', 'scatter', caseOf('scatter groups').data), box('d', 'donut', caseOf('donut').data)];
  const win = { ResizeObserver: null, requestAnimationFrame: (f) => f(), document: { body: {} } };
  const root = { ownerDocument: { defaultView: win }, querySelectorAll: () => els, querySelector: () => null, host: null, firstElementChild: null, addEventListener() {}, removeEventListener() {} };
  const links = [], points = [];
  const pc = new P.PanelCharts(root, { engine: () => Promise.resolve(engine), report: () => Promise.resolve(R), tokensFrom: () => ({ ownerDocument: { defaultView: { getComputedStyle: () => ({ getPropertyValue: () => '' }) } } }),
    onLink: (l, el) => links.push([l, el.id]), onPoint: (m, el) => points.push([m, el.id]) });
  await pc.draw();
  assert.equal(set.length, 2);
  clicks.s({ name: 'one', seriesIndex: 0, dataIndex: 0 });
  clicks.s({ name: 'two', seriesIndex: 1, dataIndex: 0 });
  assert.deepEqual(links, [[{ kind: 'book', id: 'B1' }, 's']]);
  assert.deepEqual(points, [[{ ev: 'p1' }, 's'], [{ ev: 'p2' }, 's']]);
  assert.equal(els[0].__markAt({ name: 'two', seriesIndex: 1, dataIndex: 0 }), 1);
  assert.equal(els[1].__markAt({ name: 'FX', seriesIndex: 0, dataIndex: 1 }), 1);       // the donut's bar, by its place in the panel's bars
  clicks.d({ name: 'FX', dataIndex: 1 });
  assert.equal(points.length, 2);                                                         // a donut slice carries no point of its own (as before)
});

test('waterfall: the step labels are flat, turned up or left out as labelFit says for the step count and the size; the grid keeps room for them', () => {
  const steps = (n) => Array.from({ length: n }, (_, i) => ({ label: 'S' + i, from: i, to: i + 1, value: 1, text: '+12,345,678' }));
  const fit = (n, w, h) => P.labelFit(steps(n), { width: w, height: h || 360 });
  assert.equal(fit(3, 900).mode, 'flat');
  assert.equal(fit(10, 600).mode, 'up');
  assert.equal(fit(60, 400).mode, 'none');
  for (const n of [3, 10, 60]) {
    const e = P.panelReportEnv(TOK, { width: n === 3 ? 900 : n === 10 ? 600 : 400, height: 360 }), v = P.panelVisualOf('waterfall', { steps: steps(n) }, e), o = R.reportOption(v.spec, v.res, e).option;
    assert.equal(o.grid.top, P.labelFit(steps(n), { width: n === 3 ? 900 : n === 10 ? 600 : 400, height: 360 }).top);
    assert.equal(o.xAxis.axisLabel.rotate, n > 6 ? 30 : 0);
  }
});

test('line: the limit line at d.limit with its words, the mark point at d.mark, the step, a right-axis series and a point series; the axis reaches the limit', () => {
  const { built } = drawn('line'), o = built.option, first = o.series[0];
  assert.equal(first.markLine.data[0].yAxis, 3.95);
  assert.match(first.markLine.label.formatter, /^cap /);
  assert.deepEqual(first.markPoint.data[0].coord, [3, 3.6]);                                 // 5Y is the fourth x
  assert.equal(first.step, 'end');
  assert.equal(o.series[1].type, 'scatter');                                                 // the 'point' mark
  assert.ok(o.yAxis.scale && o.yAxis.max({ max: 3.9, min: 3.6 }) > 3.95 && o.yAxis.min({ max: 3.9, min: 3.6 }) < 3.6);
  const a = drawn('area right axis').built.option;
  assert.deepEqual(a.series.map((s) => s.yAxisIndex), [0, 1]);
  assert.equal(a.yAxis[1].position, 'right');
  assert.equal(a.yAxis[0].min({ min: 1, max: 3 }), 0);                                       // an area starts at zero
  assert.equal(a.series[1].type, 'bar');
});
