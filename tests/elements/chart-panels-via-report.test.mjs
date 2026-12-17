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
const env = () => P.panelReportEnv(TOK);
/** What the report part draws for a case: {v: the visual, built: the option and marks}. */
const drawn = (name) => { const c = caseOf(name), v = P.panelVisualOf(c.kind, c.data), built = R.reportOption(v.spec, v.res, env()); return { c, v, built }; };
/** The text of a tooltip the option's formatter writes for one mark. */
const tipOf = (opt, p) => String(opt.tooltip.formatter(p));
/** The point a click on the first mark gives (the draw's own mapping). */
const clickOf = (v, i) => { const m = v.evs[i] || {}; return m.ev !== undefined ? Object.assign({ ev: m.ev }, m.set ? { set: m.set } : {}) : null; };

const FACTS = {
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
    assert.deepEqual(plain(FACTS[c.kind](d)), BEFORE[name].facts);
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
