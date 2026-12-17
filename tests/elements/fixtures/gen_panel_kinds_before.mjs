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
/* Writes panel-kinds-before.json: the figures every panel chart of panel_kinds_cases.mjs drew with the OLD option builders of drishti-chart-panels (A9a S0), and
   what a click on its first mark gave (pointOf). Run it against a tree that still has the old builders (git archive <the commit before A9a> elements): OLD_ELEMENTS=<that>/elements node tests/elements/fixtures/gen_panel_kinds_before.mjs */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const P = await import((process.env.OLD_ELEMENTS ? 'file://' + process.env.OLD_ELEMENTS : '../../../elements') + '/drishti-chart-panels/src/drishti_index.js');
import { CASES, TOK, SIZE } from './panel_kinds_cases.mjs';

const n = (v) => (typeof v === 'number' ? v : null);
const facts = {
  donut: (o) => ({ total: o.title.text, slices: o.series[0].data.map((d) => ({ label: d.name, value: d.value, text: d.text })) }),
  treemap: (o) => { const out = []; o.series[0].data.forEach((d) => (d.children ? d.children.map((c) => [d.name, c]) : [[null, d]]).forEach(([g, c]) => out.push({ label: c.name, group: g, value: c.value, text: c.text, tone: c.itemStyle ? 1 : 0 }))); return out; },
  scatter: (o) => ({ x: o.xAxis.name, y: o.yAxis.name, points: [].concat(...o.series.map((s) => s.data.map((d) => ({ x: d.value[0], y: d.value[1], size: n(d.value[2]), label: d.point.label || null, group: d.point.group || null, xText: d.point.xText, yText: d.point.yText })))) }),
  histogram: (o) => ({ bins: o.series[0].data.map((d) => ({ from: d.value[0], to: d.value[1], count: d.value[2], label: d.label })), markers: o.series[0].markLine.data.map((m) => ({ value: m.xAxis, text: m.label.formatter })) }),
  waterfall: (o) => o.series[0].data.map((d) => ({ label: d.step.label, from: d.step.from, to: d.step.to, text: d.step.text, total: !!d.step.total })),
  line: (o) => ({ x: o.xAxis.data, series: o.series.map((s) => ({ name: s.name, type: s.type, values: s.data, area: !!s.areaStyle, axis: s.yAxisIndex || 0, step: s.step || null, limit: s.markLine ? s.markLine.data[0].yAxis : null, point: s.markPoint ? s.markPoint.data[0].coord : null })) })
};
facts.area = facts.line;
const out = {};
for (const c of CASES) {
  if (!facts[c.kind] || !c.data || !Object.keys(c.data).length) { continue; }
  const opt = P.panelOption(c.kind, c.data, TOK, SIZE);
  const first = [].concat(opt.series)[0].data;
  const leaf = (x) => (x && x.children ? leaf(x.children[0]) : x);
  const d0 = leaf(first && first[0]);                        // a treemap's first mark is its first cell, not its first group
  out[c.name] = { facts: JSON.parse(JSON.stringify(facts[c.kind](opt))), point: P.pointOf(c.kind, c.data, { dataIndex: 0, seriesIndex: 0, data: d0 }) };
}
writeFileSync(join(dirname(fileURLToPath(import.meta.url)), 'panel-kinds-before.json'), JSON.stringify(out, null, 1) + '\n');
console.log('wrote ' + Object.keys(out).length + ' charts');
