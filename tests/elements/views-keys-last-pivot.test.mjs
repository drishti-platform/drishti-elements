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
/* The two keys of Rachana 1.7 SPEC 2.15.8a as the pinned ViewModel schema takes them: a chart's `last` {choicesMs, defaultMs} (and a dataset that follows a live
   table) and a live or grid panel's pivot with its `fields`, `chart` and `heat`. A view without them is as it was; a wrong shape is an issue with its path. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as V from '../../elements/drishti-views-spec/src/drishti_index.js';

const SPEC = new URL('../../elements/drishti-views-spec/spec/', import.meta.url);
const VECTORS = JSON.parse(readFileSync(new URL('drishti_vectors.json', SPEC), 'utf8'));
const base = () => JSON.parse(JSON.stringify(VECTORS.views.find((v) => v.id === 'V001').view));

function withPanel(panel, dataset) {
  const vm = base();
  vm.contract = '1.7';
  vm.panels = [panel];
  vm.datasets = { d: dataset };
  return vm;
}
const fields = [{ name: 'id', type: 'string' }, { name: 'at', type: 'datetime' }, { name: 'px', type: 'number' }];
const chart = (last) => ({ id: 'c', kind: 'chart', title: 'c', span: 12, height: 8, inferred: false, empty: false, data: Object.assign({ dataset: 'd', type: 'bar', x: 'at', y: [{ field: 'px' }] }, last ? { last: last } : {}) });
const live = { key: ['id'], fields: fields, live: { table: 'ticks', window: 600, everyMs: 500 } };

test('a chart with last over a live dataset is valid, and a chart without it is the chart of today', () => {
  assert.deepEqual(V.validate(withPanel(chart({ choicesMs: [30000, 60000], defaultMs: 60000 }), live), { strict: true }).issues, []);
  assert.deepEqual(V.validate(withPanel(chart(null), live), { strict: true }).issues, []);
});

test('last is refused with a path when it is not {choicesMs, defaultMs}', () => {
  const r = V.validate(withPanel(chart({ choicesMs: '1m', defaultMs: 60000 }), live), { strict: true });
  assert.equal(r.ok, false);
  assert.ok(r.issues.some((i) => i.path.startsWith('panels[0].data.last')), JSON.stringify(r.issues));
  const unknown = V.validate(withPanel(chart({ choicesMs: [1000], defaultMs: 1000, window: 5 }), live), { strict: true });
  assert.ok(unknown.issues.some((i) => /window/.test(i.path + i.message)), JSON.stringify(unknown.issues));
});

const grid = (pivot) => ({ id: 'g', kind: 'live', title: 'g', span: 12, height: 8, inferred: false, empty: false, data: { dataset: 'd', columns: [{ field: 'id' }, { field: 'px' }], pivot: pivot } });

test('a live or grid pivot carries fields, chart and heat', () => {
  const ok = { rows: ['id'], columns: [], values: [{ field: 'px', agg: 'sum' }], fields: ['id', 'px'], chart: 'bar', heat: true };
  assert.deepEqual(V.validate(withPanel(grid(ok), live), { strict: true }).issues, []);
  assert.deepEqual(V.validate(withPanel(grid({ rows: ['id'], columns: [], values: [{ field: 'px', agg: 'sum' }] }), live), { strict: true }).issues, []);
  const bad = V.validate(withPanel(grid(Object.assign({}, ok, { heat: 'yes' })), live), { strict: true });
  assert.ok(bad.issues.some((i) => i.path.endsWith('pivot.heat')), JSON.stringify(bad.issues));
});
