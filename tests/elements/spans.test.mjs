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
/* The spans engine without a page: rows into a tree (an unknown parent a root, a loop of parents cut), open spans growing to the clock,
   the three modes of one model (trace, gantt with its links, timeline with the parents ignored), the window (zoom, pan, reset), the cut
   line, additive and non-additive figures, transactions, the axis ticks, the layout in pixels, and the table alternative. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../elements/drishti-tree-spans/src/drishti_index.js';
import { restrictedValue, registerMaskReasons, clearMaskReasons } from '../../elements/drishti-values/src/drishti_index.js';

const ROWS = () => [
  { id: 'run', label: 'Load run', kind: 'job', start: 0, end: 1000, status: 'ok', values: { rows: 90, p99: 7 } },
  { id: 'read', parent: 'run', label: 'Read', kind: 'step', start: 0, end: 300, status: 'ok', values: { rows: 60, p99: 3 }, markers: [{ at: 150, label: 'retry', tone: 'warn' }] },
  { id: 'write', parent: 'run', label: 'Write', kind: 'step', start: 300, end: 900, status: 'failed', after: ['read'], values: { rows: 30, p99: 9 } },
  { id: 'tail', parent: 'write', label: 'Flush', kind: 'call', start: 700, end: null, after: ['write'] }
];
const mk = (o) => new T.SpansModel(Object.assign({ rows: ROWS(), now: () => 1200, measures: [{ field: 'rows' }, { field: 'p99', label: 'p99', additive: false }], openDepth: -1 }, o));

test('a trace is a tree: children in start order, closed spans hide their children, an unknown parent is a root, a loop is cut', () => {
  const m = mk({ openDepth: 1 });
  assert.deepEqual(m.visible().map((r) => r.span.id + ':' + r.depth), ['run:0', 'read:1', 'write:1']);
  assert.equal(m.toggle('write', true), true);
  assert.deepEqual(m.visible().map((r) => r.span.id), ['run', 'read', 'write', 'tail']);
  m.toggle('run', false);
  assert.deepEqual(m.visible().map((r) => r.span.id), ['run']);
  const odd = new T.SpansModel({ rows: [{ id: 'a', parent: 'b', start: 0, end: 1 }, { id: 'b', parent: 'a', start: 0, end: 1 }, { id: 'c', parent: 'zz', start: 2, end: 3 }] });
  assert.equal(odd.visible().length, 3);                                                 // no span is lost to the loop or the unknown parent
  assert.throws(() => new T.SpansModel({ rows: [{ start: 1 }] }), /needs an id/);
});

test('an open span grows to the clock; times may be numbers or date text', () => {
  let t = 1200;
  const m = mk({ now: () => t });
  assert.equal(m.span('tail').open, true);
  assert.equal(m.duration(m.span('tail')), 500);
  t = 2000;
  assert.equal(m.duration(m.span('tail')), 1300);
  assert.equal(m.hasOpen(), true);
  assert.deepEqual(m.extent(), [0, 2000]);
  assert.equal(T.spanTime('2026-11-28T10:00:00Z'), Date.parse('2026-11-28T10:00:00Z'));
  assert.equal(T.spanTime('12'), 12);
  assert.ok(Number.isNaN(T.spanTime(null)));
});

test('one model, three modes: the timeline ignores parents, the gantt adds the links, nothing else changes', () => {
  const m = mk();
  const rows = m.visible();
  assert.equal(m.layout(rows, 1000).links.length, 0);                                    // trace: no links
  m.setMode('gantt');
  const links = m.layout(m.visible(), 1000).links;
  assert.deepEqual(links.map((k) => k.from + '>' + k.to).sort(), ['read>write', 'write>tail']);
  const l = links.find((k) => k.to === 'write');
  assert.equal(l.x1, 300 * (1000 / 1200));                                               // from the end of read, at the window's scale
  m.setMode('timeline');
  assert.deepEqual(m.visible().map((r) => r.span.id + ':' + r.depth), ['run:0', 'read:0', 'write:0', 'tail:0']);
  assert.equal(m.setMode('nonsense'), 'timeline');
});

test('the window: zoom about a time, pan within the extent, reset; the layout clips bars to it', () => {
  const m = mk();
  assert.deepEqual(m.window(), [0, 1200]);
  const w = m.zoom(2, 600);
  assert.deepEqual(w, [300, 900]);
  assert.deepEqual(m.pan(100), [400, 1000]);
  const L = m.layout(m.visible(), 600);
  const run = L.bars.find((b) => b.id === 'run'), read = L.bars.find((b) => b.id === 'read');
  assert.equal(run.clipLeft, true); assert.equal(run.clipRight, false);                      // it starts before the window and ends exactly at its edge
  assert.equal(run.x, 0); assert.equal(run.w, 600);
  assert.equal(read.hidden, true);                                                         // read ended before the window
  m.zoom(0.0001);
  assert.deepEqual(m.window(), [0, 1200]);                                                // zooming out past the extent shows all
  m.zoom(4, 100); m.setWindow();
  assert.equal(m.win, null);
});

test('the cut line names what was running there', () => {
  const m = mk();
  assert.deepEqual(m.atCut(), []);
  m.setCut(350);
  assert.deepEqual(m.atCut().map((s) => s.id), ['run', 'write']);
  m.setCut(1100);
  assert.deepEqual(m.atCut().map((s) => s.id), ['tail']);                                 // the open span runs to now
  assert.equal(m.setCut(null), null);
});

test('figures: an additive parent without its own sums its children; a non-additive one is never summed; a restricted one stays restricted', () => {
  const m = mk({ rows: [{ id: 'p', start: 0, end: 10 }, { id: 'a', parent: 'p', start: 0, end: 5, values: { rows: 2, p99: 4 } }, { id: 'b', parent: 'p', start: 5, end: 10, values: { rows: 3, p99: 6 } }] });
  assert.deepEqual(m.figure('p', 'rows'), { value: 5, own: false, additive: true });
  assert.deepEqual(m.figure('p', 'p99'), { value: null, own: false, additive: false });
  m.applyTransaction({ update: [{ id: 'b', values: { rows: restrictedValue('entitlement'), p99: 6 } }] });
  assert.equal(m.figure('p', 'rows').value.$masked, true);
  assert.deepEqual(m.table().head.slice(-2), ['rows', 'p99 ◆']);                       // the lozenge marks the non-additive column
});

test('a transaction adds, merges and removes (a removed span takes its children); listeners hear it; an update keeps an open span open', () => {
  const m = mk();
  let heard = 0;
  m.onChange(() => { heard++; });
  assert.deepEqual(m.applyTransaction({ add: [{ id: 'x', parent: 'read', start: 10, end: 20 }] }), { added: 1, updated: 0, removed: 0 });
  assert.equal(m.span('read').kids.length, 1);
  m.applyTransaction({ update: [{ id: 'tail', status: 'ok' }] });
  assert.equal(m.span('tail').open, true);
  assert.equal(m.span('tail').tone, 'good');
  m.applyTransaction({ update: [{ id: 'tail', end: 800 }] });
  assert.equal(m.span('tail').open, false);
  assert.deepEqual(m.applyTransaction({ remove: ['write'] }), { added: 0, updated: 0, removed: 2 });
  assert.equal(m.span('tail'), null);
  assert.ok(heard >= 4);
});

test('the axis has round ticks, and the table alternative has every span with offsets and a restricted label as words', () => {
  assert.deepEqual(T.axisTicks(0, 1000, 5), [0, 200, 400, 600, 800, 1000]);
  assert.deepEqual(T.axisTicks(5, 5, 5), [5]);
  registerMaskReasons({ entitlement: 'your entitlements do not include this' });
  const m = mk({ rows: [{ id: 'a', label: restrictedValue('entitlement'), start: 100, end: 400 }] });
  const t = m.table();
  assert.equal(t.rows.length, 1);
  assert.deepEqual(t.rows[0].slice(2, 5), [0, 300, 300]);                                 // start and end as offsets from the first start, then the duration
  assert.equal(t.rows[0][0][0].reason, 'entitlement');                                    // the view writes it as "Restricted (entitlement)"
  clearMaskReasons();
});
