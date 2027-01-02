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
/* E5-1: one read policy (abort, one retry), frames reaching a chart, a map, a tree and a graph, the incremental live chart (100 points a second for 30 s,
   one apply per paint, the window honoured, no late frame) and the link state kept in a route and read back. Synthetic data only. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../../elements/drishti-linked/src/drishti_index.js';
import { keysContext } from '../../elements/drishti-linked/src/drishti_contexts.js';
import * as V from '../../elements/drishti-linked-live/src/drishti_live-entry.js';

const DESKS = ['Rates', 'Credit', 'FX', 'Equity'];
const trades = (n) => Array.from({ length: n }, (_, i) => ({ id: 'T-' + i, desk: DESKS[i % 4], qty: i % 10 }));
const soon = (fn, ms) => setTimeout(fn, ms || 0);

/** a coordinator over one entry, reads through `reader`, timers real and short */
function rig(reader, retry) {
  const frame = new L.PageFrame({ reader: reader }).declare('t', { key: ['id'], asOf: 'follow' });
  frame.ingest('t', { asOf: 'live' }, { rows: trades(8), version: { epoch: 1, seq: 1 } });
  const clock = new L.PageClock();
  const co = new L.LinkCoordinator({ frame: frame, clock: clock, schedule: soon, cancel: clearTimeout, debounce: 0, retry: retry || { retries: 1, delay: 0 } });
  co.register({ id: 'p', kind: 'grid', data: { dataset: 't' } }, { view: frame.view('t', { id: 'p' }), entry: 't' });
  return { frame, clock, co };
}

// ---- X02: abort and one retry on every read of an entry ----------------------------------------------------------------------------------------

test('a failed read is read again once, then the page has the rows', async () => {
  let n = 0;
  const r = rig(() => { n++; return n === 1 ? Promise.reject(new Error('503')) : Promise.resolve({ rows: trades(3), version: { epoch: 1, seq: 2 } }); });
  r.clock.set({ date: '2026-11-20' });
  await r.co.flush();
  assert.equal(n, 2);
  assert.equal(r.co.stats.retries, 1);
  assert.equal(r.frame.slotOf('t').table.length, 3);
  r.co.dispose();
});

test('a read that fails twice fails (one retry only), and an answer of 4xx is not retried', async () => {
  let n = 0;
  const r = rig(() => { n++; return Promise.reject(new Error('503')); });
  r.clock.set({ date: '2026-11-20' });
  await r.co.flush();
  assert.equal(n, 2);
  assert.equal(r.co.stats.failed, 1);
  r.co.dispose();
  let m = 0;
  const q = rig(() => { m++; const e = new Error('forbidden'); e.status = 403; return Promise.reject(e); });
  q.clock.set({ date: '2026-11-20' });
  await q.co.flush();
  assert.equal(m, 1);
  assert.equal(q.co.stats.retries, 0);
  q.co.dispose();
});

test('a superseded read is aborted, also while it waits to be retried, and its answer is never kept', async () => {
  const sigs = []; let n = 0;
  const r = rig((q) => { sigs.push(q.signal); n++; return n === 1 ? Promise.reject(new Error('503')) : new Promise((ok) => q.signal.addEventListener('abort', () => ok({ rows: trades(1) }))); }, { retries: 1, delay: 60000 });
  r.clock.set({ date: '2026-11-20' });
  await new Promise((ok) => setTimeout(ok, 20));                                      // the first read failed and waits 60 s to be read again
  r.clock.set({ date: '2026-11-19' });                                                // superseded: the wait is cancelled
  assert.ok(sigs[0].aborted);
  await new Promise((ok) => setTimeout(ok, 20));
  assert.equal(n, 2, 'the waiting retry was dropped; only the new request read');
  assert.ok(sigs[1] !== sigs[0]);
  r.clock.set('live');
  await r.co.flush();
  r.co.dispose();
});

// ---- X02: frames reach a chart, a map, a tree and a graph ---------------------------------------------------------------------------------------

const paints = () => { const p = { q: [], at: (fn) => { p.q.push(fn); }, fire: () => { const q = p.q; p.q = []; q.forEach((f) => f()); } }; return p; };

test('a chart takes the rows of a view as views over the columns (no row copied), once per paint', () => {
  const frame = new L.PageFrame().declare('t', { key: ['id'] });
  frame.ingest('t', { asOf: 'live' }, { rows: trades(100), version: { epoch: 1, seq: 1 } });
  const view = frame.view('t'), pt = paints(), drawn = [];
  const chart = { rows: [], map: null, draw: () => drawn.push(chart.rows.length), emit: () => undefined };
  const off = V.bindChart(chart, view, { paint: pt.at });
  assert.equal(chart.rows.length, 100);
  assert.deepEqual(Object.keys(chart.rows[3]), ['$i'], 'a view reads its columns, nothing was copied');
  assert.equal(chart.rows[3].desk, 'Equity');
  view.setFilter({ filter: { field: 'desk', op: 'eq', value: 'FX' }, highlight: null });
  view.setFilter({ filter: { field: 'desk', op: 'eq', value: 'Rates' }, highlight: null });
  assert.equal(drawn.length, 1, 'two changes before a paint: nothing drawn yet');
  pt.fire();
  assert.deepEqual(drawn, [100, 25], 'one draw for the two changes');
  off();
  view.setFilter({ filter: null, highlight: null }); pt.fire();
  assert.equal(drawn.length, 2, 'stopped');
  const mapped = { rows: [], map: { n: 0, draw() { this.n++; } }, draw: () => assert.fail('a map draws itself'), emit: () => undefined };
  V.bindChart(mapped, view, { paint: pt.at });
  assert.equal(mapped.map.n, 1);
});

test('a tree and a graph take their nodes from views, once per paint', () => {
  const frame = new L.PageFrame().declare('n', { key: ['id'] }).declare('e', { key: ['id'] });
  frame.ingest('n', { asOf: 'live' }, { rows: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C' }], version: { epoch: 1, seq: 1 } });
  frame.ingest('e', { asOf: 'live' }, { rows: [{ id: 'e1', source: 'a', target: 'b' }], version: { epoch: 1, seq: 1 } });
  const nv = frame.view('n'), ev = frame.view('e'), pt = paints(), got = [];
  V.bindTree({ setData: (d) => got.push(d) }, nv, { source: { idField: 'id', parentField: 'parent' }, paint: pt.at });
  assert.equal(got[0].idField, 'id'); assert.deepEqual(got[0].rows.map((r) => r.id), ['a', 'b', 'c']); assert.equal(got[0].rows[0].label, 'A');
  const g = [];
  const off = V.bindGraph({ setData: (d) => g.push(d) }, nv, ev, { paint: pt.at });
  assert.deepEqual(g[0].edges, [{ id: 'e1', source: 'a', target: 'b' }]);
  nv.setFilter({ filter: { field: 'id', op: 'in', value: ['a', 'b'] }, highlight: null });
  pt.fire();
  assert.deepEqual(got[1].rows.map((r) => r.id), ['a', 'b']);
  assert.equal(g.length, 2); assert.deepEqual(g[1].nodes.map((r) => r.id), ['a', 'b']);
  off();
});

// ---- X04: the incremental live chart -------------------------------------------------------------------------------------------------------------

/** a chart stand-in: what LiveChart reads (spec, built, engine, rows) */
function fakeChart(spec, live) {
  const chart = { spec: Object.assign({ kind: 'line', x: { field: 'TS', type: 'time' }, y: { field: 'PX' }, live: live }, spec), rows: [], map: null, sets: [], events: [], applied: [],
    built: { option: { series: [{ type: 'line', field: 'PX', data: [] }] } }, emit: (n, d) => chart.events.push([n, d]), apply: (tx) => { chart.applied.push(tx); (tx.add || []).forEach((r) => chart.rows.push(r)); } };
  chart.drawn = chart.rows;
  chart.engine = { setOption: (o) => chart.sets.push(o) };
  return chart;
}
const tick = (i) => ({ TS: 1000000 + i * 10, PX: 100 + (i % 7) * 0.25, id: 'k' + i });

test('100 points a second for 30 s: one apply per paint, no option rebuilt, the window kept, the last point always drawn', () => {
  const chart = fakeChart({ id: 'id' }, { keep: 60 }), pt = paints(), live = new V.LiveChart(chart, { paint: pt.at });
  let i = 0, frames = 0;
  for (let ms = 0; ms < 30000; ms += 16) {                                           // 60 paints a second, 100 points a second
    while (i < Math.floor((ms + 16) * 100 / 1000)) { live.push([tick(i++)]); }
    pt.fire(); frames++;
    const data = chart.built.option.series[0].data;
    if (i) { assert.equal(data[data.length - 1].value[0], tick(i - 1).TS, 'no late frame at paint ' + frames); }
  }
  assert.equal(i, 3000);
  assert.equal(chart.rows.length, 60, 'live.keep honoured');
  assert.equal(chart.built.option.series[0].data.length, 60);
  assert.equal(live.stats.rebuilt, 0, 'the kind builder was never asked again');
  assert.equal(chart.applied.length, 0);
  assert.ok(live.stats.applies <= frames && live.stats.applies === chart.sets.length, 'one engine update per apply: ' + live.stats.applies + ' of ' + frames + ' paints');
  const d = chart.built.option.series[0].data;
  d.forEach((p, k) => assert.deepEqual(p.r, [k], 'a point still names its row'));
  assert.equal(chart.rows[0].id, 'k2940');
  assert.equal(d[0].ids[0], 'k2940');
});

test('a rolling window by time counts from the newest point', () => {
  const chart = fakeChart({}, { keepMs: 100 }), pt = paints(), live = new V.LiveChart(chart, { paint: pt.at });
  live.push(Array.from({ length: 30 }, (_, i) => tick(i))); pt.fire();                // 10 ms apart, 300 ms of data
  const xs = chart.built.option.series[0].data.map((p) => p.value[0]);
  assert.equal(xs[xs.length - 1] - xs[0], 100);
  assert.equal(xs.length, 11);
  assert.equal(chart.rows.length, 11);
});

test('what the increment cannot keep equal to a rebuild takes the chart\'s own path', () => {
  const chart = fakeChart({}, null), pt = paints(), live = new V.LiveChart(chart, { paint: pt.at });
  live.push([tick(5)]); pt.fire();
  live.push([tick(5)]); pt.fire();                                                   // the same x again: a rebuild would add the two up
  assert.equal(live.stats.rebuilt, 1);
  assert.equal(chart.applied.length, 1);
  const stacked = fakeChart({ stack: true }, null), l2 = new V.LiveChart(stacked, { paint: pt.at });
  l2.push([tick(1)]); pt.fire();
  assert.equal(l2.stats.rebuilt, 1);
  const cat = fakeChart({ x: { field: 'TS', type: 'category' } }, null), l3 = new V.LiveChart(cat, { paint: pt.at });
  l3.push([tick(1)]); pt.fire();
  assert.equal(l3.stats.rebuilt, 1);
  live.delta({ add: [tick(9)], update: [{ id: 'k9', PX: 1 }], remove: [] }); pt.fire();
  assert.equal(chart.applied[chart.applied.length - 1].update.length, 1, 'a changed row is the chart\'s own path');
});

test('the live-delta adapter gives a chart its changes once per paint', () => {
  const frame = new L.PageFrame().declare('t', { key: ['id'] }), clock = new L.PageClock(), pt = paints();
  frame.ingest('t', { query: null, asOf: 'live' }, { rows: [{ id: 'a', amt: 1 }], names: ['id', 'amt'], version: { epoch: 1, seq: 1 } });
  const co = new L.LinkCoordinator({ frame: frame, clock: clock, schedule: soon, cancel: clearTimeout, debounce: 0 });
  let h = {}; const a = new V.LiveDeltaAdapter({ frame, coordinator: co, clock, entry: 't', channel: { subscribe: (x) => { h = x; return () => undefined; } }, paint: pt.at, schedule: () => 1, cancel: () => undefined });
  a.load({ rows: [{ id: 'a', version: 1, doc: { id: 'a', amt: 1 } }], names: ['id', 'amt'], version: { epoch: 1, seq: 1 } });
  const got = []; a.onDelta((d) => got.push(d));
  h.rows({ upserts: [{ id: 'b', version: 1, doc: { id: 'b', amt: 2 } }], seq: 2, epoch: 1 });
  h.rows({ upserts: [{ id: 'a', version: 2, doc: { id: 'a', amt: 9 } }, { id: 'c', version: 1, doc: { id: 'c', amt: 3 } }], removes: [], seq: 3, epoch: 1 });
  assert.equal(got.length, 0);
  pt.fire();
  assert.equal(got.length, 1);
  assert.deepEqual(got[0].add.map((r) => r.id), ['b', 'c']);
  assert.deepEqual(got[0].update.map((r) => r.id), ['a']);
  a.dispose(); co.dispose();
});

// ---- L05: link groups, brushes and as-of survive a route round trip -----------------------------------------------------------------------------

function linkedPage() {
  const frame = new L.PageFrame().declare('t', { key: ['id'] });
  frame.ingest('t', { asOf: 'live' }, { rows: trades(40), version: { epoch: 1, seq: 1 } });
  const clock = new L.PageClock(), co = new L.LinkCoordinator({ frame: frame, clock: clock, schedule: soon, cancel: clearTimeout, debounce: 0 });
  const views = {};
  [['bars', 'chart', { as: 'filter', brush: 'pick', by: ['desk'], group: 'risk' }], ['grid', 'grid', { as: 'filter', group: 'risk' }], ['rng', 'line', { as: 'filter', brush: 'x', by: ['qty'] }]].forEach(([id, kind, interact]) => {
    views[id] = frame.view('t', { id: id }); co.register({ id: id, kind: kind, interact: interact, data: { dataset: 't' } }, { view: views[id], entry: 't' });
  });
  return { frame, clock, co, views };
}

test('link groups, a brush and the as-of survive a route round trip as text', () => {
  const a = linkedPage();
  a.co.publish('bars', L.pickContext(['desk'], [['Rates'], ['FX']]));
  a.co.publish('rng', L.rangeContext('qty', 2, 5));
  a.clock.set({ date: '2026-11-20' });
  const text = V.linkStateText(a.co, a.clock);
  assert.equal(typeof text, 'string');
  const b = linkedPage();                                                            // the page again, from its route
  const done = V.restoreLinkState(b.co, b.clock, text);
  assert.deepEqual(done, { ok: true, brushes: 2, dropped: 0, reason: null });
  assert.equal(V.linkStateText(b.co, b.clock), text, 'the same state is the same text');
  assert.deepEqual(b.clock.value, a.clock.value);
  assert.equal(b.views.grid.length, a.views.grid.length, 'the held rows are filtered by the restored brushes');
  assert.ok(b.views.grid.length < 40);
  a.co.dispose(); b.co.dispose();
});

test('a state that is not readable, of another form, or names a missing panel or a bad context is refused or trimmed, never guessed', () => {
  const p = linkedPage();
  assert.equal(V.restoreLinkState(p.co, p.clock, '{nope').ok, false);
  assert.equal(V.restoreLinkState(p.co, p.clock, JSON.stringify({ v: 9, brushes: [] })).ok, false);
  const text = JSON.stringify({ v: 1, brushes: [['risk', 'bars', L.pickContext(['desk'], [['Rates']])], ['risk', 'gone', keysContext(['T-1'])], ['risk', 'grid', { kind: 'nope' }]], asOf: 'live', paused: false });
  assert.deepEqual(V.restoreLinkState(p.co, p.clock, text), { ok: true, brushes: 1, dropped: 2, reason: null });
  p.co.dispose();
});

test('syncLinkState reads the saved text once and writes when a brush or the as-of changes', () => {
  const a = linkedPage(), store = { v: null, writes: [], read() { return this.v; }, write(t) { this.v = t; this.writes.push(t); } };
  const off = V.syncLinkState(a.co, a.clock, store);
  a.co.publish('bars', L.pickContext(['desk'], [['Rates']]));
  a.clock.set({ date: '2026-11-19' });
  assert.equal(store.writes.length, 2);
  off();
  a.clock.set('live');
  assert.equal(store.writes.length, 2, 'stopped');
  const b = linkedPage();
  V.syncLinkState(b.co, b.clock, store);
  assert.deepEqual(b.clock.value, { date: '2026-11-19' });
  a.co.dispose(); b.co.dispose();
});
