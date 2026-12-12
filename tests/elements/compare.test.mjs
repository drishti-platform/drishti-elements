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
/* The run compare engine under Node (ELM-025): a matching by id (A's order, B-only spans after their parent), the changes derived and the host's own word
   kept, runs that started at different times lined up by offsets, deltas of duration and figures (a restricted figure makes a restricted delta), the
   changes-only filter and the step between changes, the one shared window, the layout from SpansModel, unpaired spans never dropped, and the table of pairs.
   The drawn form is tested in test_elements_compare_browser.py. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { CompareModel, matchById, CHANGE_TONES } from '../../elements/drishti-tree-compare/src/drishti_index.js';
import { restrictedValue } from '../../elements/drishti-values/src/drishti_index.js';

const RUN_A = () => [
  { id: 'run', label: 'Run', start: 1000, end: 2000, status: 'ok', values: { rows: 90 } },
  { id: 'read', parent: 'run', label: 'Read', start: 1000, end: 1300, status: 'ok', values: { rows: 60 } },
  { id: 'write', parent: 'run', label: 'Write', start: 1300, end: 1900, status: 'ok', values: { rows: 30 } },
  { id: 'gone', parent: 'run', label: 'Cleanup', start: 1900, end: 2000, status: 'ok' }
];
// run B started on another day (offset 5000000); write is slower and failed, a check is new, read is unchanged
const RUN_B = () => [
  { id: 'run', label: 'Run', start: 5001000, end: 5002300, status: 'failed', values: { rows: 70 } },
  { id: 'read', parent: 'run', label: 'Read', start: 5001000, end: 5001300, status: 'ok', values: { rows: 60 } },
  { id: 'write', parent: 'run', label: 'Write', start: 5001300, end: 5002200, status: 'failed', values: { rows: 10 } },
  { id: 'check', parent: 'write', label: 'Check', start: 5001800, end: 5002200, status: 'ok' }
];
const mk = (o) => new CompareModel(Object.assign({ a: RUN_A(), b: RUN_B(), measures: [{ field: 'rows', label: 'Rows' }], now: () => 9e6 }, o));

test('matchById pairs by id in run A order; a span only in B follows the span its parent is paired with', () => {
  assert.deepEqual(matchById(RUN_A(), RUN_B()), [{ a: 'run', b: 'run' }, { a: 'read', b: 'read' }, { a: 'write', b: 'write' }, { a: null, b: 'check' }, { a: 'gone', b: null }]);
});

test('changes are derived (same, changed, added, removed, moved) and a host word is kept; each change has a tone word', () => {
  const m = mk();
  assert.deepEqual(m.rows.map((r) => r.a && r.b ? r.a.id + ':' + r.change : (r.a ? r.a.id : r.b.id) + ':' + r.change), ['run:changed', 'read:same', 'write:changed', 'check:added', 'gone:removed']);
  assert.deepEqual(m.rows.map((r) => r.tone), ['warn', 'muted', 'warn', 'good', 'bad']);
  assert.deepEqual(CHANGE_TONES, { same: 'muted', changed: 'warn', moved: 'info', added: 'good', removed: 'bad' });
  const moved = new CompareModel({ a: [{ id: 'p', start: 0, end: 9 }, { id: 'q', start: 0, end: 9 }, { id: 'x', parent: 'p', start: 1, end: 2 }], b: [{ id: 'p', start: 0, end: 9 }, { id: 'q', start: 0, end: 9 }, { id: 'x', parent: 'q', start: 1, end: 2 }] });
  assert.equal(moved.rows.find((r) => r.a.id === 'x').change, 'moved');
  const host = mk({ pairs: [{ a: 'read', b: 'read', change: 'reviewed' }], changeTones: { reviewed: 'info' } });
  assert.equal(host.rows[0].change, 'reviewed'); assert.equal(host.rows[0].tone, 'info'); assert.equal(host.rows[0].word, 'reviewed');
  const alike = new CompareModel({ a: [{ id: 'x', start: 0, end: 100 }], b: [{ id: 'x', start: 0, end: 130 }] });
  assert.equal(alike.rows[0].change, 'changed');                                                        // no tolerance given: any difference is a change
  assert.equal(new CompareModel({ a: [{ id: 'x', start: 0, end: 100 }], b: [{ id: 'x', start: 0, end: 130 }], tolerance: 50 }).rows[0].change, 'same');
  assert.equal(mk({ tolerance: 400 }).rows.find((r) => r.a && r.a.id === 'write').change, 'changed');        // the status differs: still a change
});

test('runs line up by their own first start: the offsets and the deltas are the runs\' own', () => {
  const m = mk(), w = m.rows[2];
  assert.equal(m.A.duration(w.a), 600); assert.equal(m.B.duration(w.b), 900);
  assert.equal(w.dur, 300); assert.equal(w.start, 0);
  assert.deepEqual(m.window(), [0, 1300]);                   // the longer run's length
  const ba = m.bar(m.rows[1], 'a', 1300, 1), bb = m.bar(m.rows[1], 'b', 1300, 1);
  assert.equal(ba.x, bb.x); assert.equal(ba.w, bb.w);       // the same span in two runs of different days draws the same bar
  assert.equal(m.bar(m.rows[3], 'a', 1300, 3), null);       // check is not in A
});

test('figures carry their delta; a restricted figure makes a restricted delta; a missing side has none', () => {
  const m = mk(), f = (i) => m.rows[i].figures[0];
  assert.deepEqual([f(0).a, f(0).b, f(0).delta], [90, 70, -20]);
  assert.equal(f(1).delta, 0);
  assert.equal(f(3).delta, null);
  const mask = restrictedValue('audit');
  const a = RUN_A(); a[2].values.rows = mask;
  assert.equal(mk({ a: a }).rows[2].figures[0].delta, mask);
});

test('changes only keeps the rows that changed; step walks the changes, never wraps', () => {
  const m = mk();
  assert.equal(m.visible().length, 5);
  assert.equal(m.setChangesOnly(true), true);
  assert.deepEqual(m.visible().map((r) => r.key), ['r0', 'r2', 'r3', 'r4']);
  assert.equal(m.step(null, 1).key, 'r0'); assert.equal(m.step('r0', 1).key, 'r2'); assert.equal(m.step('r2', -1).key, 'r0'); assert.equal(m.step('r4', 1), null); assert.equal(m.step(null, -1).key, 'r4');
  let n = 0; m.onChange(() => { n++; }); m.setChangesOnly(true); assert.equal(n, 0); m.setChangesOnly(false); assert.equal(n, 1);
  assert.deepEqual(mk().counts(), { changed: 2, same: 1, added: 1, removed: 1 });
  assert.equal(mk().step('r1', 1).key, 'r2');              // from an unchanged row the next change is found in the full list
});

test('one window for both runs: zoom, pan and reset move both waterfalls', () => {
  const m = mk();
  m.zoom(2, 650);
  const [t0, t1] = m.window();
  assert.ok(t1 - t0 < 1300 && t0 > 0);
  const x = m.bar(m.rows[2], 'a', 600, 2).x, y = m.bar(m.rows[2], 'b', 600, 2).x;
  assert.equal(x, y);
  m.pan(100); assert.ok(m.window()[0] > t0);
  m.setWindow(); assert.deepEqual(m.window(), [0, 1300]);
});

test('spans no pair names are appended, an unknown id is counted, a pair of nothing is skipped; the table has a row per pair', () => {
  const m = mk({ pairs: [{ a: 'run', b: 'run' }, { a: 'nope', b: 'read' }, { a: null, b: null }] });
  assert.equal(m.unknown, 1);
  assert.deepEqual(m.unpaired, { a: 3, b: 2 });
  assert.equal(m.rows.length, 7);
  const t = mk().table();
  assert.equal(t.rows.length, 5);
  assert.deepEqual(t.head.slice(0, 3), ['Span in A', 'Span in B', 'Change']);
  assert.deepEqual(t.head.slice(-3), ['Rows A', 'Rows B', 'Rows change']);
  assert.deepEqual(t.rows[2].slice(2, 8), ['Changed', 300, 300, 600, 900, 300]);
  assert.throws(() => mk({ a: [{ start: 1 }] }), /needs an id/);
});
